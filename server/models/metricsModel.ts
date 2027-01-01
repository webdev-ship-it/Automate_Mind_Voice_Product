/**
 * ============================================================================
 * AutomateMind Voice Platform - Server Runtime Telemetry & Metrics Model
 * ============================================================================
 * 
 * Purpose:
 *   Tracks real-time runtime telemetry and performance counters for active voice
 *   streaming sessions:
 *     - activeSessions: Currently open bidirectional WebSockets.
 *     - totalCalls: Lifetime accumulated calls handled since server boot.
 *     - totalInterruptionCount: Total caller barge-in / speech cutoffs handled.
 *     - totalAudioSecondsStreamed: Cumulative PCM audio streamed to callers.
 *     - errorsCount: Handled network or speech synthesis exceptions.
 *     - startTime: Server boot timestamp for uptime calculation.
 * 
 * Architecture Role: In-Memory Runtime Telemetry Model (Service / Model Layer)
 */

export interface ServerMetrics {
  activeSessions: number;
  totalCalls: number;
  totalInterruptionCount: number;
  totalAudioSecondsStreamed: number;
  errorsCount: number;
  startTime: number;
}

export const metrics: ServerMetrics = {
  activeSessions: 0,
  totalCalls: 0,
  totalInterruptionCount: 0,
  totalAudioSecondsStreamed: 0,
  errorsCount: 0,
  startTime: Date.now(),
};
