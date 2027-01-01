/**
 * ============================================================================
 * AutomateMind Voice Engine - Real-Time Gemini Live Audio WebSocket Service
 * ============================================================================
 * 
 * Purpose:
 *   Acts as the mission-critical bi-directional audio bridge between the caller's
 *   browser and the Google Gemini Live API (`gemini-3.8-live`).
 * 
 * Core Architectural Responsibilities:
 *   1. WebSocket Lifecycle Management: Handles HTTP Upgrade requests on `/ws/live`.
 *   2. Audio Packet Downlink/Uplink:
 *      - Client -> Server: Receives 24kHz/16kHz Base64 PCM16 audio chunks from browser microphone.
 *      - Server -> Client: Forwards raw PCM16 audio chunks returned by Gemini Live.
 *   3. Interrupt & Barge-In Detection: Detects caller interruptions and signals browser
 *      audio engine to flush playback buffer instantaneously.
 *   4. Function Calling Execution: Defines `hangupCall` tool so the model automatically
 *      triggers a polite telecom hang-up tone upon bidding farewell.
 *   5. BYAK Failover Routing: Seamlessly falls back from client key to global fallback key.
 * 
 * Architecture Role: Real-Time Audio Streaming Engine (Service Layer)
 */

import http from 'http';
import crypto from 'crypto';
import { WebSocketServer, WebSocket } from 'ws';
import { Modality, Type } from '@google/genai';
import { metrics } from '../models/metricsModel';
import { getSiteById, loadSites } from '../models/siteModel';
import { getGlobalAiFallbackConfig } from '../models/settingsModel';
import { executeWithAiFallback } from './aiResolver';
import { validateSessionToken } from '../controllers/sessionController';
import { saveLead, upsertLeadBySession, LeadRecord, TranscriptEntry } from '../models/leadModel';
import { sendLeadAlertEmail } from './resendService';

/**
 * Attaches the WebSocket server to the Node.js HTTP server.
 * Listens for connection upgrades on `/ws/live`.
 */
export function attachLiveVoiceService(server: http.Server): WebSocketServer {
  const wss = new WebSocketServer({ noServer: true });

  server.on('upgrade', (request, socket, head) => {
    try {
      const reqUrl = request.url || '/';
      if (reqUrl.startsWith('/ws/live')) {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    } catch (err) {
      console.error('WebSocket upgrade error:', err);
      try {
        socket.destroy();
      } catch (e) {
        // ignore
      }
    }
  });

  wss.on('connection', async (clientWs: WebSocket, request: http.IncomingMessage) => {
    metrics.activeSessions += 1;
    metrics.totalCalls += 1;
    const sessionStartTime = Date.now();

    let siteId = 'default';
    let token = '';

    try {
      const rawUrl = request.url || '/';
      const parsedUrl = new URL(rawUrl, 'http://127.0.0.1');
      siteId = parsedUrl.searchParams.get('siteId') || 'default';
      token = parsedUrl.searchParams.get('token') || '';
    } catch (e) {
      console.warn('Could not parse upgrade URL, using defaults:', e);
    }

    // Strict Ephemeral Session Token Enforcement (blocks unauthorized quota drain!)
    const tokenCheck = validateSessionToken(token, siteId);
    if (!tokenCheck.valid) {
      console.warn(`[LiveVoice] Rejected WebSocket connection for site "${siteId}": ${tokenCheck.reason}`);
      try {
        clientWs.send(
          JSON.stringify({
            type: 'error',
            code: 'INVALID_SESSION_TOKEN',
            message: tokenCheck.reason || 'Unauthorized WebSocket session token',
          })
        );
      } catch {
        // ignore
      }
      setTimeout(() => {
        try {
          clientWs.close(4001, 'Unauthorized');
        } catch {
          // ignore
        }
      }, 60);
      metrics.activeSessions = Math.max(0, metrics.activeSessions - 1);
      return;
    }

    const effectiveSiteId = tokenCheck.record?.siteId || siteId;
    const callSessionId = crypto.randomUUID();
    const transcriptBuffer: TranscriptEntry[] = [];
    const appendTranscript = (speaker: 'caller' | 'agent', rawText?: string) => {
      const text = String(rawText || '').replace('[CALL_COMPLETE]', '').trim();
      if (!text) return;
      const last = transcriptBuffer[transcriptBuffer.length - 1];
      if (last && last.speaker === speaker && last.text.length < 240) {
        last.text = `${last.text} ${text}`.trim().slice(0, 320);
        last.at = new Date().toISOString();
      } else {
        transcriptBuffer.push({ speaker, text: text.slice(0, 320), at: new Date().toISOString() });
        if (transcriptBuffer.length > 24) {
          transcriptBuffer.shift();
        }
      }
    };

    // Resolve site configuration from verified token siteId
    let site = getSiteById(effectiveSiteId);
    if (!site) {
      const allSites = loadSites();
      site = allSites[0] || null;
    }

    if (!site || !site.enabled) {
      clientWs.send(JSON.stringify({ type: 'error', message: site ? 'This agent is currently disabled' : 'No active voice agent configured' }));
      setTimeout(() => {
        try {
          clientWs.close(4001, 'Unavailable');
        } catch {
          // ignore
        }
      }, 100);
      metrics.activeSessions = Math.max(0, metrics.activeSessions - 1);
      return;
    }

    let liveSession: any = null;
    let isCleaningUp = false;

    let isClosingTurnActive = false;
    let farewellSafetyTimer: NodeJS.Timeout | null = null;
    let silenceTimer: NodeJS.Timeout | null = null;
    let silenceStrikeCount = 0;
    const silenceTimeoutSeconds = Number(site.silenceTimeoutSeconds) || 2.5;
    const silenceTimeoutMs = Math.max(1500, silenceTimeoutSeconds * 1000);
    const silenceEnabled = site.silenceFollowupEnabled !== false;
    let isAgentSpeaking = false;
    let userWasSpeaking = false;
    let consecutiveQuietChunks = 0;
    let consecutiveSpeakingChunks = 0;

    const cleanup = () => {
      if (isCleaningUp) return;
      isCleaningUp = true;
      if (farewellSafetyTimer) {
        clearTimeout(farewellSafetyTimer);
        farewellSafetyTimer = null;
      }
      if (silenceTimer) {
        clearTimeout(silenceTimer);
        silenceTimer = null;
      }
      metrics.activeSessions = Math.max(0, metrics.activeSessions - 1);
      const sessionDurationSeconds = Math.round((Date.now() - sessionStartTime) / 1000);
      metrics.totalAudioSecondsStreamed += sessionDurationSeconds;

      if (liveSession) {
        try {
          liveSession.close?.();
        } catch (e) {
          // ignore
        }
        liveSession = null;
      }

      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.close();
      }
    };

    try {
      const globalAiConfig = getGlobalAiFallbackConfig();
      const hasKey = Boolean(
        site.customApiKey?.trim() ||
        site.fallbackApiKey?.trim() ||
        globalAiConfig.apiKey
      );

      if (!hasKey) {
        clientWs.send(
          JSON.stringify({
            type: 'error',
            message: 'No Gemini API key is configured. Add an agent key or configure GEMINI_API_KEY in .env / Global Settings.',
          })
        );
        clientWs.close();
        return;
      }

      // Build authoritative system instructions
      const systemPrompt = [
        site.systemInstructions,
        `Agent Name: ${site.agentName}`,
        `Business/Website: ${site.businessName}`,
        site.purpose ? `Agent Purpose: ${site.purpose}` : '',
        site.faq ? `Business Knowledge & FAQ:\n${site.faq}` : '',
        `Opening greeting to speak: "${site.welcomeGreeting}"`,
        `Closing greeting to speak when ending: "${site.closingGreeting}"`,
        site.dsp?.speakingSpeed && site.dsp.speakingSpeed > 105
          ? `Speaking Pace & Cadence Directive: Speak in a brisk, rapid, energetic conversational tempo (~${(
              site.dsp.speakingSpeed / 100
            ).toFixed(
              2
            )}x speed). Deliver words swiftly, fluidly, and dynamically without dragging pauses, while maintaining your 100% natural human vocal pitch, resonance, and crisp diction.`
          : site.dsp?.speakingSpeed && site.dsp.speakingSpeed < 95
          ? `Speaking Pace & Cadence Directive: Speak in a calm, relaxed, deliberate tempo (~${(
              site.dsp.speakingSpeed / 100
            ).toFixed(2)}x speed) with clear, patient articulation.`
          : '',
        site.leadConfig?.enabled
          ? [
              '=== REAL-TIME LEAD CAPTURE DIRECTIVE ===',
              `Target Qualification Criteria / Trigger Topic: "${site.leadConfig.triggerTopic || 'Inquiries about appointments, services, pricing, or consultations'}"`,
              `When the caller inquires about or discusses the qualification topic above:`,
              `1. Actively and politely ask for their contact details (${site.leadConfig.requiredFields && site.leadConfig.requiredFields.length > 0 ? site.leadConfig.requiredFields.join(', ') : 'their name and telephone number or email address'}).`,
              `2. As soon as you gather their contact details or they express strong interest, IMMEDIATELY call the "captureLead" function tool. This instantly records the lead into the system and dispatches an automated notification email to the client (${site.leadConfig.destinationEmail || 'business inbox'}).`,
              `3. After executing "captureLead", deliver this exact verbal confirmation warmly to the caller: "${site.leadConfig.confirmationMessage || "I've noted down your details and notified our team so they can reach out to you promptly!"}"`,
              '========================================',
            ].join('\n')
          : '',
        'Human Conversational Reflexes & Attentive Receptionist Behavior:',
        '1. Incomplete Thoughts / Abrupt Stops: If the caller starts speaking but stops in the middle or leaves a sentence unfinished (e.g., "I was wondering...", "Could you check..."), prompt them naturally like an attentive human (e.g., "Go ahead, what were you thinking?", "You were saying? How can I help with that?", or "What were you about to ask?").',
        '2. Hesitation & Filler Words: If the caller hesitates with filler words (e.g., "Um...", "Uh...", "Well, let me think..."), respond warmly and patiently without cutting them off (e.g., "Take your time, what\'s on your mind?", "No rush, whenever you\'re ready!").',
        '3. Noise Interruption & Garbled Audio: If an interruption occurs but the caller\'s voice is drowned out by sudden background noise, static, or is completely muffled, acknowledge it explicitly and politely ask them to repeat (e.g., "Sorry, I caught some background noise there—could you please repeat that?", "There was a bit of noise on the line, could you say that again?").',
        '4. Unclear Intent: If the caller says something unclear, ask a gentle clarifying question rather than guessing.',
        `5. Natural Conversation Closure & Telecom Auto-Hangup: When the customer says goodbye, thanks you, or signals the end of the conversation (e.g., "thanks, goodbye", "that will be all", "have a great day", "bye bye", "talk to you later"): Deliver a brief, warm 1-2 sentence parting statement thanking them for connecting with ${site.businessName} AND immediately invoke the hangupCall tool. You MUST invoke the hangupCall tool whenever you say goodbye or conclude the call so the line cuts automatically.`,
        'General Voice Rules: Keep all spoken answers brief, natural, conversational, and direct (1-3 sentences). Do not use markdown, emojis, asterisks, or bullet points in your speech.',
      ]
        .filter(Boolean)
        .join('\n\n');

      const selectedModel = site.model || globalAiConfig.liveModel || 'gemini-4-live';

      const functionDeclarations: any[] = [
        {
          name: 'hangupCall',
          description:
            'Call this function immediately whenever you speak your closing greeting or when the user says goodbye or concludes the conversation, so the telecom line cuts automatically.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              reason: {
                type: Type.STRING,
                description: 'Reason for closing the call (e.g. user_farewell, task_completed)',
              },
            },
          },
        },
      ];

      if (site.leadConfig?.enabled) {
        functionDeclarations.push({
          name: 'captureLead',
          description:
            'Call this function in real-time when the caller expresses interest in the qualifying topic or provides contact information to record the lead and dispatch an email alert to the client.',
          parameters: {
            type: Type.OBJECT,
            properties: {
              callerName: {
                type: Type.STRING,
                description: 'Full name or first name of the caller',
              },
              callerPhone: {
                type: Type.STRING,
                description: 'Caller phone number or mobile number',
              },
              callerEmail: {
                type: Type.STRING,
                description: 'Caller email address',
              },
              leadTopic: {
                type: Type.STRING,
                description: 'The specific topic, service, or inquiry the caller requested',
              },
              urgency: {
                type: Type.STRING,
                description: 'Lead urgency level: high, medium, or standard',
              },
              summary: {
                type: Type.STRING,
                description: 'Concise summary of what the caller needs or requested',
              },
              keyNotes: {
                type: Type.STRING,
                description: 'Additional context, timeline, budget, or preferred callback time',
              },
            },
            required: ['summary'],
          },
        });
      }

      const liveConfig: any = {
        responseModalities: [Modality.AUDIO],
        inputAudioTranscription: {},
        outputAudioTranscription: {},
        tools: [
          {
            functionDeclarations,
          },
        ],
        speechConfig: {
          voiceConfig: {
            prebuiltVoiceConfig: {
              voiceName: site.voice || 'Kore',
            },
          },
        },
        systemInstruction: systemPrompt,
      };


      const triggerSilenceFollowUp = (overrideStrike?: number) => {
        if (silenceTimer) {
          clearTimeout(silenceTimer);
          silenceTimer = null;
        }
        if (isClosingTurnActive || isAgentSpeaking || !liveSession || clientWs.readyState !== WebSocket.OPEN) return;

        silenceStrikeCount = overrideStrike !== undefined ? overrideStrike : silenceStrikeCount + 1;
        console.log(`[Silence Watchdog] Silence detected (${(silenceTimeoutMs / 1000).toFixed(1)}s pause). Strike ${silenceStrikeCount}/3 for agent "${site.agentName || site.name}"`);

        clientWs.send(
          JSON.stringify({
            type: 'silence_checkin_triggered',
            strike: silenceStrikeCount,
            timeoutSeconds: silenceTimeoutMs / 1000,
          })
        );

        let instruction = '';
        if (silenceStrikeCount === 1) {
          if (site.silenceFollowupMode === 'custom' && site.silenceFollowupPrompt?.trim()) {
            instruction = `[System directive: The caller paused and has been silent for ${(silenceTimeoutMs / 1000).toFixed(1)}s. Speak directly to them now and say: "${site.silenceFollowupPrompt.trim()}"]`;
          } else {
            instruction = `[System directive: The caller stopped speaking and has been completely silent for ${(silenceTimeoutMs / 1000).toFixed(1)}s. Speak directly to them right now with a brief, warm 1-sentence check-in such as: "Go ahead, what's on your mind?", "Take your time, I'm listening!", or "You were saying? How can I help?"]`;
          }
        } else if (silenceStrikeCount === 2) {
          instruction = `[System directive: The caller is still quiet. Speak directly to them now with a short, patient 1-sentence check-in: "Just checking in—are you still with me, or would you like a moment?"]`;
        } else {
          isClosingTurnActive = true;
          const farewell = site.silenceClosingMessage?.trim() || site.closingGreeting?.trim() || `Thank you for connecting with ${site.businessName || site.clientName || 'us'}. Have a wonderful day!`;
          instruction = `[System directive: The customer is unresponsive after multiple check-ins. Speak this exact polite closing goodbye wishing them well: "${farewell}". At the very end, conclude the call and call the hangupCall tool.]`;
        }

        try {
          isAgentSpeaking = true;
          liveSession.sendClientContent({
            turns: [
              {
                role: 'user',
                parts: [{ text: instruction }],
              },
            ],
            turnComplete: true,
          });
        } catch (err) {
          console.error('Failed to send silence followup turn:', err);
          isAgentSpeaking = false;
        }

        if (silenceStrikeCount >= 3) {
          isClosingTurnActive = true;
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(JSON.stringify({ type: 'closing_turn_initiated', reason: 'silence_timeout' }));
          }
          if (!farewellSafetyTimer) {
            farewellSafetyTimer = setTimeout(() => {
              cleanup();
            }, 25000);
          }
        }
      };

      const resetAndArmSilenceWatchdog = () => {
        if (silenceTimer) {
          clearTimeout(silenceTimer);
          silenceTimer = null;
        }
        if (!silenceEnabled || isClosingTurnActive || isAgentSpeaking || clientWs.readyState !== WebSocket.OPEN) return;
        silenceTimer = setTimeout(() => {
          triggerSilenceFollowUp();
        }, silenceTimeoutMs);
      };

      const liveCallbacks = {
        onmessage: (message: any) => {
          if (clientWs.readyState !== WebSocket.OPEN) return;

          // Capture streamed caller & agent transcripts (bounded rolling excerpt for CRM)
          const callerTranscript = message.serverContent?.inputTranscription?.text;
          if (callerTranscript) {
            appendTranscript('caller', callerTranscript);
          }
          const agentTranscript = message.serverContent?.outputTranscription?.text;
          if (agentTranscript) {
            appendTranscript('agent', agentTranscript);
          }

          // Check for audio chunk from model turn
          const parts = message.serverContent?.modelTurn?.parts;
          if (parts && Array.isArray(parts)) {
            // Agent is speaking: disarm silence timer
            isAgentSpeaking = true;
            if (silenceTimer) {
              clearTimeout(silenceTimer);
              silenceTimer = null;
            }

            for (const part of parts) {
              if (part.text && typeof part.text === 'string' && !agentTranscript) {
                appendTranscript('agent', part.text);
              }
              if (part.inlineData?.data) {
                clientWs.send(
                  JSON.stringify({
                    type: 'audio_chunk',
                    audio: part.inlineData.data,
                  })
                );
              }
            }
          }

          // Check for tool calls (e.g. hangupCall, captureLead)
          const toolCalls = message.toolCall?.functionCalls;
          if (toolCalls && Array.isArray(toolCalls)) {
            for (const fc of toolCalls) {
              if (fc.name === 'hangupCall') {
                console.log(`[Gemini Live] hangupCall function invoked by AI model. Marking closing turn.`);
                isClosingTurnActive = true;
                clientWs.send(
                  JSON.stringify({
                    type: 'closing_turn_initiated',
                    reason: fc.args?.reason || 'user_farewell',
                  })
                );
                try {
                  liveSession.sendToolResponse({
                    functionResponses: [
                      {
                        id: fc.id,
                        name: 'hangupCall',
                        response: { output: { status: 'call_cut_confirmed' } },
                      },
                    ],
                  });
                } catch (e) {
                  console.warn('sendToolResponse note:', e);
                }
              }

              if (fc.name === 'captureLead') {
                console.log(`[Gemini Live] captureLead invoked for agent "${site.name}" (session ${callSessionId}):`, fc.args);
                const leadArgs: any = fc.args || {};
                const leadId = `lead-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
                const newLead: LeadRecord = {
                  id: leadId,
                  siteId: site.id,
                  callSessionId,
                  agentName: site.agentName,
                  businessName: site.businessName,
                  callerName: leadArgs.callerName ? String(leadArgs.callerName).trim() : undefined,
                  callerPhone: leadArgs.callerPhone ? String(leadArgs.callerPhone).trim() : undefined,
                  callerEmail: leadArgs.callerEmail ? String(leadArgs.callerEmail).trim() : undefined,
                  topic: leadArgs.leadTopic ? String(leadArgs.leadTopic).trim() : (site.leadConfig?.triggerTopic || 'General Inquiry'),
                  urgency: (leadArgs.urgency === 'high' || leadArgs.urgency === 'medium' ? leadArgs.urgency : 'standard') as 'high' | 'medium' | 'standard',
                  summary: leadArgs.summary ? String(leadArgs.summary).trim() : 'Qualified caller inquiry captured during voice call',
                  keyNotes: leadArgs.keyNotes ? String(leadArgs.keyNotes).trim() : undefined,
                  transcriptExcerpt: [...transcriptBuffer],
                  status: 'new',
                  emailStatus: site.leadConfig?.destinationEmail ? 'retrying' : 'not_configured',
                  createdAt: new Date().toISOString(),
                };

                // Deduplicate repeated captureLead calls within the same live call session
                upsertLeadBySession(callSessionId, newLead).then(async ({ lead: savedLead, isUpdate }) => {
                  let emailResult: { success: boolean; messageId?: string; error?: string; attempts?: number; configMissing?: boolean } = {
                    success: false,
                    error: 'Not configured',
                  };

                  // Only send a fresh alert email on first capture OR if contact email/phone just arrived
                  const shouldDispatchEmail =
                    Boolean(site.leadConfig?.destinationEmail) &&
                    (!isUpdate || savedLead.emailStatus !== 'sent');

                  if (shouldDispatchEmail) {
                    try {
                      emailResult = await sendLeadAlertEmail(savedLead, site.leadConfig);
                      savedLead.emailAttempts = (savedLead.emailAttempts || 0) + (emailResult.attempts || 1);
                      if (emailResult.success) {
                        savedLead.emailSentTo = site.leadConfig!.destinationEmail;
                        savedLead.emailSentAt = new Date().toISOString();
                        savedLead.emailStatus = 'sent';
                        savedLead.lastEmailError = '';
                        await saveLead(savedLead);
                      } else {
                        savedLead.emailStatus = emailResult.configMissing ? 'not_configured' : 'failed';
                        savedLead.lastEmailError = emailResult.error || 'Delivery failed';
                        await saveLead(savedLead);
                      }
                    } catch (mailErr: any) {
                      console.error('[LiveVoice] Error sending lead alert email:', mailErr);
                      savedLead.emailStatus = 'failed';
                      savedLead.lastEmailError = mailErr?.message || String(mailErr);
                      await saveLead(savedLead);
                    }
                  } else if (isUpdate && savedLead.emailStatus === 'sent') {
                    emailResult = { success: true };
                  }

                  // Notify live browser client
                  if (clientWs.readyState === WebSocket.OPEN) {
                    clientWs.send(
                      JSON.stringify({
                        type: 'lead_captured',
                        lead: savedLead,
                        deduplicated: isUpdate,
                        emailDispatched: emailResult.success,
                        recipientEmail: site.leadConfig?.destinationEmail,
                      })
                    );
                  }
                }).catch((err) => {
                  console.error('[LiveVoice] Error saving lead record:', err);
                });

                // Respond to Gemini Live immediately so caller hears instant natural verbal confirmation
                try {
                  liveSession.sendToolResponse({
                    functionResponses: [
                      {
                        id: fc.id,
                        name: 'captureLead',
                        response: {
                          output: {
                            status: 'lead_recorded_and_dispatched',
                            leadId: newLead.id,
                            destinationEmail: site.leadConfig?.destinationEmail || 'client inbox',
                          },
                        },
                      },
                    ],
                  });
                } catch (e) {
                  console.warn('sendToolResponse captureLead note:', e);
                }
              }
            }
          }

          // Check if parts include farewell or [CALL_COMPLETE] marker
          if (parts && Array.isArray(parts)) {
            for (const part of parts) {
              if (part.text && typeof part.text === 'string') {
                const isFarewell =
                  part.text.includes('[CALL_COMPLETE]') ||
                  /\b(goodbye|bye[- ]?bye|have a (great|wonderful|good|fantastic|nice) day|thank you for (calling|connecting|reaching out|your time)|take care|pleasure (talking|speaking|helping)|let you go for now|talk to you soon)\b/i.test(
                    part.text
                  );
                if (isFarewell) {
                  isClosingTurnActive = true;
                  clientWs.send(
                    JSON.stringify({
                      type: 'call_complete_signaled',
                    })
                  );
                }
              }
            }
          }

          // Check for interruption signal from Gemini
          if (message.serverContent?.interrupted) {
            metrics.totalInterruptionCount += 1;
            clientWs.send(
              JSON.stringify({
                type: 'interrupted',
                timestamp: Date.now(),
              })
            );
          }

          // Check for turn completion
          if (message.serverContent?.turnComplete) {
            isAgentSpeaking = false;
            consecutiveQuietChunks = 0;
            consecutiveSpeakingChunks = 0;

            clientWs.send(
              JSON.stringify({
                type: 'turn_complete',
                isClosingTurn: isClosingTurnActive,
              })
            );

            if (isClosingTurnActive) {
              clientWs.send(
                JSON.stringify({
                  type: 'closing_turn_complete',
                  streamEnded: true,
                })
              );
              // Authoritative server-side fallback safety disconnect (25s emergency timer)
              if (!farewellSafetyTimer) {
                farewellSafetyTimer = setTimeout(() => {
                  cleanup();
                }, 25000);
              }
            } else {
              // Agent finished speaking: arm silence watchdog
              resetAndArmSilenceWatchdog();
            }
          }
        },
        onerror: (err: any) => {
          console.error('Gemini Live API error:', err);
          metrics.errorsCount += 1;
          if (clientWs.readyState === WebSocket.OPEN) {
            clientWs.send(
              JSON.stringify({
                type: 'error',
                message: 'Gemini Live engine error',
                details: err?.message || String(err),
              })
            );
          }
        },
        onclose: () => {
          cleanup();
        },
      };

      // Unified 3-Tier Live Connection Failover:
      //   Tier 1: Agent Primary (DB key + DB model)
      //   Tier 2: Agent Backup  (DB key + DB model)
      //   Tier 3: Global Fallback (UI override or `.env` key + model)
      const resolvedLive = await executeWithAiFallback({
        feature: 'live_voice',
        site: {
          id: site.id,
          name: site.name,
          customApiKey: site.customApiKey,
          model: site.model || globalAiConfig.liveModel,
          fallbackApiKey: site.fallbackApiKey,
          fallbackModel: site.fallbackModel,
        },
        globalCfg: globalAiConfig,
        runner: async (candidate, client) => {
          console.log(`[Gemini Live] Connecting "${site!.name}" via ${candidate.tier} (${candidate.model}, ${candidate.maskedKey})...`);
          return client.live.connect({
            model: candidate.model,
            config: liveConfig,
            callbacks: liveCallbacks,
          });
        },
      });

      liveSession = resolvedLive.result;
      const keySource = resolvedLive.finalTier;
      const activeModel = resolvedLive.finalModel;
      const fallbackWarning = resolvedLive.fallbackWarning;

      // Notify client that connection is live and ready
      clientWs.send(
        JSON.stringify({
          type: 'ready',
          siteId: site.id,
          agentName: site.agentName,
          clientName: site.clientName || site.businessName,
          clientTag: site.clientTag || 'general',
          voice: site.voice,
          preset: site.preset,
          dsp: site.dsp,
          welcomeGreeting: site.welcomeGreeting,
          model: activeModel || selectedModel,
          silenceTimeoutSeconds,
          silenceFollowupEnabled: site.silenceFollowupEnabled !== false,
          silenceFollowupMode: site.silenceFollowupMode || 'dynamic',
          keySource,
          activeTier: resolvedLive.finalTier,
          maskedKeyUsed: resolvedLive.maskedKeyUsed,
          fallbackUsed: resolvedLive.fallbackUsed,
          fallbackWarning,
        })
      );

      // Trigger Authoritative Initial Welcome Greeting Turn
      if (liveSession && site.welcomeGreeting) {
        try {
          liveSession.sendClientContent({
            turns: [
              {
                role: 'user',
                parts: [
                  {
                    text: `[Call initiated. Please speak your exact opening greeting now: "${site.welcomeGreeting}"]`,
                  },
                ],
              },
            ],
            turnComplete: true,
          });
        } catch (err) {
          console.error('Failed to send opening greeting turn:', err);
        }
      }

      // Handle incoming client messages
      clientWs.on('message', (raw) => {
        try {
          const msg = JSON.parse(raw.toString());

          // Client microphone audio chunk (supports both 'audio_chunk' and 'audio_input')
          if ((msg.type === 'audio_chunk' || msg.type === 'audio_input') && msg.audio) {
            let isUserSpeaking = false;

            // 1. Inspect client VAD flag if provided
            if (typeof msg.isSpeaking === 'boolean') {
              isUserSpeaking = msg.isSpeaking;
            } else {
              // 2. Authoritative server-side RMS check on 16kHz PCM16 samples
              try {
                const rawBuf = Buffer.from(msg.audio, 'base64');
                const sampleCount = Math.floor(rawBuf.length / 2);
                if (sampleCount > 0) {
                  let sumSq = 0;
                  for (let i = 0; i < rawBuf.length - 1; i += 2) {
                    const sample = rawBuf.readInt16LE(i) / 32768.0;
                    sumSq += sample * sample;
                  }
                  const rms = Math.sqrt(sumSq / sampleCount);
                  isUserSpeaking = rms >= 0.012;
                }
              } catch {
                isUserSpeaking = false;
              }
            }

            // Always forward audio input to Gemini Live session
            if (liveSession) {
              try {
                liveSession.sendRealtimeInput({
                  mediaChunks: [
                    {
                      data: msg.audio,
                      mimeType: 'audio/pcm;rate=16000',
                    },
                  ],
                  audio: {
                    data: msg.audio,
                    mimeType: 'audio/pcm;rate=16000',
                  },
                });
              } catch (err) {
                console.error('Failed to send audio chunk to Gemini Live:', err);
              }
            }

            // Silence Watchdog VAD state machine:
            if (isUserSpeaking) {
              consecutiveSpeakingChunks++;
              consecutiveQuietChunks = 0;

              // Caller is actively speaking: disarm watchdog and reset strikes
              if (consecutiveSpeakingChunks >= 2) {
                userWasSpeaking = true;
                if (silenceTimer) {
                  clearTimeout(silenceTimer);
                  silenceTimer = null;
                }
                silenceStrikeCount = 0;
              }
            } else {
              consecutiveSpeakingChunks = 0;
              consecutiveQuietChunks++;

              // Caller just finished talking and transitioned to silence: arm watchdog
              if (userWasSpeaking && consecutiveQuietChunks >= 2) {
                userWasSpeaking = false;
                resetAndArmSilenceWatchdog();
              } else if (!silenceTimer && !isAgentSpeaking && !isClosingTurnActive && silenceEnabled) {
                // If line is quiet and watchdog is not running, arm it
                resetAndArmSilenceWatchdog();
              }
            }
          }

          // Client local interruption notification
          if (msg.type === 'client_interrupted') {
            metrics.totalInterruptionCount += 1;
            userWasSpeaking = true;
            if (silenceTimer) {
              clearTimeout(silenceTimer);
              silenceTimer = null;
            }
            silenceStrikeCount = 0;
          }

          // Silence follow-up trigger from client-side fallback watchdog
          if (msg.type === 'silence_followup') {
            const strike = Number(msg.strike || (silenceStrikeCount + 1));
            triggerSilenceFollowUp(strike);
          }

          // Graceful Immediate Call Termination
          if (msg.type === 'end_call_request') {
            cleanup();
          }
        } catch (e) {
          console.error('Error processing client message:', e);
        }
      });

      clientWs.on('close', () => {
        cleanup();
      });

      clientWs.on('error', (err) => {
        console.error('Client WebSocket error:', err);
        cleanup();
      });
    } catch (err: any) {
      console.error('Failed to establish Gemini Live session:', err);
      metrics.errorsCount += 1;
      if (clientWs.readyState === WebSocket.OPEN) {
        clientWs.send(
          JSON.stringify({
            type: 'error',
            message: 'Could not connect to Gemini Live engine',
            details: err?.message || String(err),
          })
        );
      }
      cleanup();
    }
  });

  return wss;
}
