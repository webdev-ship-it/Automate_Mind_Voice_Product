/**
 * ============================================================================
 * AutomateMind Voice Platform - Admin Email & Password Authentication Gate
 * ============================================================================
 *
 * Restricts dashboard, API key settings, diagnostics, and CRM access strictly
 * to verified administrator emails listed in `VITE_ADMIN_EMAILS` (with backward
 * compatibility for `VITE_ADMIN_EMAIL`). Supports Forgot Password reset and
 * in-app Email Verification resend/refresh without browser pop-ups.
 */

import React, { useState } from 'react';
import {
  Mic2,
  ShieldCheck,
  LogOut,
  AlertTriangle,
  Loader2,
  Mail,
  Lock,
  Eye,
  EyeOff,
  CheckCircle2,
  ArrowLeft,
  RefreshCw,
} from 'lucide-react';
import {
  loginWithEmail,
  sendPasswordReset,
  resendVerificationEmail,
  reloadCurrentUser,
  logoutUser,
} from '../services/firebase';

const rawAllowedEmails =
  import.meta.env.VITE_ADMIN_EMAILS ||
  import.meta.env.VITE_ADMIN_EMAIL ||
  'villanvillan073@gmail.com';

export const ADMIN_EMAILS = Array.from(
  new Set(
    String(rawAllowedEmails)
      .split(',')
      .map((email) => email.trim().toLowerCase())
      .filter(Boolean)
  )
);

export const ADMIN_EMAIL = ADMIN_EMAILS[0] || 'villanvillan073@gmail.com';

export function isAllowedAdminEmail(email) {
  const normalized = String(email || '').trim().toLowerCase();
  if (!normalized) return false;
  return ADMIN_EMAILS.includes(normalized);
}

function mapAuthError(err) {
  const code = err?.code || '';
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/invalid-email':
      return 'Please enter a valid email address.';
    case 'auth/user-disabled':
      return 'This account has been disabled. Contact the workspace owner.';
    case 'auth/too-many-requests':
      return 'Too many attempts. Please wait a moment and try again.';
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not enabled yet in Firebase Console (Authentication → Sign-in method).';
    case 'auth/network-request-failed':
      return 'Network error. Please check your connection and try again.';
    default:
      return err?.message || 'Authentication failed. Please try again.';
  }
}

export default function AdminAuthGate({ currentUser, isAuthChecking, onUserReloaded }) {
  const [mode, setMode] = useState('login'); // 'login' | 'forgot'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [authError, setAuthError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');
  const [isResendingVerify, setIsResendingVerify] = useState(false);
  const [isCheckingVerify, setIsCheckingVerify] = useState(false);

  const handleSignIn = async (e) => {
    e.preventDefault();
    setAuthError('');
    setStatusMessage('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      setAuthError('Please enter both your email address and password.');
      return;
    }

    setIsSubmitting(true);
    try {
      await loginWithEmail(trimmedEmail, password);
      setPassword('');
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePasswordReset = async (e) => {
    e.preventDefault();
    setAuthError('');
    setStatusMessage('');

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      setAuthError('Please enter your email address to receive a password reset link.');
      return;
    }

    setIsSubmitting(true);
    try {
      await sendPasswordReset(trimmedEmail);
      setStatusMessage(
        'If an account exists for that email, a password reset link has been sent. Please check your inbox (and spam folder).'
      );
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    setAuthError('');
    setStatusMessage('');
    setIsResendingVerify(true);
    try {
      await resendVerificationEmail();
      setStatusMessage('Verification email sent! Check your inbox, click the link, then click "I\'ve Verified — Refresh".');
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsResendingVerify(false);
    }
  };

  const handleRefreshVerification = async () => {
    setAuthError('');
    setStatusMessage('');
    setIsCheckingVerify(true);
    try {
      const refreshed = await reloadCurrentUser();
      if (refreshed?.emailVerified) {
        if (onUserReloaded) onUserReloaded(refreshed);
      } else {
        setAuthError('Email is still unverified. Click the link in your inbox first, then try again.');
      }
    } catch (err) {
      setAuthError(mapAuthError(err));
    } finally {
      setIsCheckingVerify(false);
    }
  };

  const handleSignOut = async () => {
    setAuthError('');
    setStatusMessage('');
    try {
      await logoutUser();
    } catch (err) {
      setAuthError(err?.message || 'Could not sign out.');
    }
  };

  if (isAuthChecking) {
    return (
      <div className="min-h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-400 font-mono text-sm space-y-3">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
        <div>Verifying admin session...</div>
      </div>
    );
  }

  const isWrongAccount = currentUser && !isAllowedAdminEmail(currentUser.email);
  const isUnverifiedAdmin =
    currentUser && isAllowedAdminEmail(currentUser.email) && !currentUser.emailVerified;

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 selection:bg-indigo-500/30">
      <div className="w-full max-w-md bg-slate-900/90 border border-slate-800 rounded-2xl shadow-2xl p-8 space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center space-y-3">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center shadow-lg shadow-indigo-500/20">
            <Mic2 className="w-6 h-6 text-white" />
          </div>
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-white">AutomateMind</h1>
            <p className="text-xs text-slate-400 mt-1">
              Agency Voice Platform &amp; Leads CRM
            </p>
          </div>
        </div>

        {/* State 1: Signed in, but NOT in admin allowlist */}
        {isWrongAccount ? (
          <div className="p-4 bg-rose-950/40 border border-rose-800/70 rounded-xl space-y-3 text-xs text-rose-200">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <div className="font-bold text-rose-300">Access Restricted</div>
                <p className="text-rose-200/90 leading-relaxed">
                  Signed in as <strong className="font-mono">{currentUser.email || 'unknown'}</strong>, which is not authorized for this admin workspace. Please sign in with an approved admin account.
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleSignOut}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-semibold text-xs transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              Sign Out &amp; Switch Account
            </button>
          </div>
        ) : isUnverifiedAdmin ? (
          /* State 2: Signed in & allowlisted, but email verification pending */
          <div className="space-y-4">
            <div className="p-4 bg-amber-950/40 border border-amber-800/70 rounded-xl space-y-2 text-xs text-amber-100">
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-bold text-amber-300">Verify Your Email</div>
                  <p className="text-amber-100/90 leading-relaxed">
                    Your account <strong className="font-mono">{currentUser.email}</strong> is authorized, but its email address must be verified before opening the workspace.
                  </p>
                </div>
              </div>
            </div>

            {authError && (
              <div className="p-3 bg-rose-950/40 border border-rose-800/70 rounded-xl text-xs text-rose-300">
                {authError}
              </div>
            )}

            {statusMessage && (
              <div className="p-3 bg-emerald-950/40 border border-emerald-800/70 rounded-xl text-xs text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{statusMessage}</span>
              </div>
            )}

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={handleRefreshVerification}
                disabled={isCheckingVerify}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold text-xs transition-colors cursor-pointer"
              >
                {isCheckingVerify ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Checking verification...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-4 h-4" />
                    <span>I&apos;ve Verified — Refresh</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleResendVerification}
                disabled={isResendingVerify}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 disabled:opacity-60 text-slate-200 border border-slate-700 font-semibold text-xs transition-colors cursor-pointer"
              >
                {isResendingVerify ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Sending email...</span>
                  </>
                ) : (
                  <>
                    <Mail className="w-4 h-4" />
                    <span>Send Verification Email</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleSignOut}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800/70 font-medium text-xs transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        ) : mode === 'forgot' ? (
          /* State 3: Forgot Password Reset Form */
          <form onSubmit={handlePasswordReset} className="space-y-4">
            <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl text-xs text-slate-300 leading-relaxed">
              Enter your admin email address and we&apos;ll send you a secure link to reset your password.
            </div>

            {authError && (
              <div className="p-3 bg-rose-950/40 border border-rose-800/70 rounded-xl text-xs text-rose-300">
                {authError}
              </div>
            )}

            {statusMessage && (
              <div className="p-3 bg-emerald-950/40 border border-emerald-800/70 rounded-xl text-xs text-emerald-300 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                <span>{statusMessage}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="reset-email" className="block text-xs font-semibold text-slate-300">
                Email Address
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="reset-email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@yourdomain.com"
                  className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none transition-colors"
                  required
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-indigo-600/20 transition-colors cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Sending reset link...</span>
                </>
              ) : (
                <span>Send Reset Link</span>
              )}
            </button>

            <button
              type="button"
              onClick={() => {
                setMode('login');
                setAuthError('');
                setStatusMessage('');
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-400 hover:text-white hover:bg-slate-800/70 transition-colors cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
          </form>
        ) : (
          /* State 4: Email & Password Sign-In Form */
          <form onSubmit={handleSignIn} className="space-y-4">
            <div className="p-3.5 bg-slate-950 border border-slate-800 rounded-xl flex items-start gap-2.5 text-xs text-slate-300">
              <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                Protected admin workspace. Sign in with an authorized email and password to manage voice agents, leads, and API keys.
              </span>
            </div>

            {authError && (
              <div className="p-3 bg-rose-950/40 border border-rose-800/70 rounded-xl text-xs text-rose-300">
                {authError}
              </div>
            )}

            <div className="space-y-3">
              <div className="space-y-1.5">
                <label htmlFor="admin-email" className="block text-xs font-semibold text-slate-300">
                  Email Address
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-email"
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="admin@yourdomain.com"
                    className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl pl-10 pr-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none transition-colors"
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="admin-password" className="block text-xs font-semibold text-slate-300">
                    Password
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setAuthError('');
                      setStatusMessage('');
                    }}
                    className="text-[11px] font-semibold text-indigo-400 hover:text-indigo-300 cursor-pointer"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full bg-slate-950 border border-slate-800 focus:border-indigo-500 rounded-xl pl-10 pr-10 py-2.5 text-sm text-slate-100 placeholder-slate-600 focus:outline-none transition-colors"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="p-1.5 text-slate-500 hover:text-slate-300 absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-indigo-600 hover:bg-indigo-500 disabled:opacity-60 text-white font-bold text-sm shadow-lg shadow-indigo-600/20 transition-colors cursor-pointer"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Signing in...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-4 h-4" />
                  <span>Sign In</span>
                </>
              )}
            </button>

            <p className="text-[11px] text-center text-slate-500">
              Admin accounts are managed in Firebase Console &amp; your allowlist.
            </p>
          </form>
        )}
      </div>
    </div>
  );
}
