import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  MailCheck,
  RefreshCw,
  Shield,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  useAuth,
  validatePasswordStrength,
  validateUsernameFormat,
} from '../context/AuthContext';
import { ANIVORA_ASSETS } from '../constants/assets';

export function AuthModal() {
  const {
    firebaseUser,
    isEmailVerified,
    userPublic,
    isAdmin,
    isPrimaryAdmin,
    systemSettings,
    authLoading,
    authError,
    authModalOpen,
    authModalMode,
    pendingActionCode,
    setAuthModalMode,
    closeAuthModal,
    clearAuthError,
    signIn,
    signInWithEmail,
    registerWithEmail,
    checkUsernameAvailability,
    resendVerificationEmail,
    refreshVerificationStatus,
    requestPasswordReset,
    verifyResetCode,
    completePasswordReset,
    signOut,
  } = useAuth();

  // Sign In fields
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);

  // Register fields
  const [regEmail, setRegEmail] = useState('');
  const [regUsername, setRegUsername] = useState('');
  const [regDisplayName, setRegDisplayName] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regConfirm, setRegConfirm] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [showTermsNote, setShowTermsNote] = useState(false);
  const [usernameStatus, setUsernameStatus] = useState<{
    state: 'idle' | 'checking' | 'available' | 'taken' | 'invalid';
    message?: string;
  }>({ state: 'idle' });

  // Forgot & Reset Password fields
  const [forgotEmail, setForgotEmail] = useState('');
  const [resetEmailLabel, setResetEmailLabel] = useState<string | null>(null);
  const [resetCodeError, setResetCodeError] = useState<string | null>(null);
  const [resetCodeChecking, setResetCodeChecking] = useState(false);
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [resetConfirmPassword, setResetConfirmPassword] = useState('');
  const [showResetPw, setShowResetPw] = useState(false);

  const [notice, setNotice] = useState<string | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (!authModalOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAuthModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  useEffect(() => {
    setLocalError(null);
    setNotice(null);
  }, [authModalMode, authModalOpen]);

  // Verify password reset action code whenever entering 'reset' mode
  useEffect(() => {
    if (!authModalOpen || authModalMode !== 'reset') return;
    const code = pendingActionCode?.mode === 'resetPassword' ? pendingActionCode.oobCode : '';
    if (!code) {
      setResetCodeError('Reset token missing or expired.');
      return;
    }
    let active = true;
    setResetCodeChecking(true);
    setResetCodeError(null);
    void verifyResetCode(code).then((res) => {
      if (!active) return;
      setResetCodeChecking(false);
      if (res.ok) {
        setResetEmailLabel(res.email || null);
      } else {
        setResetCodeError(res.error || 'This reset link has expired or already been used.');
      }
    });
    return () => {
      active = false;
    };
  }, [authModalOpen, authModalMode, pendingActionCode, verifyResetCode]);

  // Live username availability check while typing in register tab
  useEffect(() => {
    if (authModalMode !== 'register') return;
    const raw = regUsername.trim();
    if (!raw) {
      setUsernameStatus({ state: 'idle' });
      return;
    }
    const fmtErr = validateUsernameFormat(raw);
    if (fmtErr) {
      setUsernameStatus({ state: 'invalid', message: fmtErr });
      return;
    }
    setUsernameStatus({ state: 'checking', message: 'Checking availability...' });
    const timer = window.setTimeout(() => {
      void checkUsernameAvailability(raw).then((res) => {
        if (res.available) {
          setUsernameStatus({ state: 'available', message: `@${res.normalized} is available` });
        } else {
          setUsernameStatus({
            state: 'taken',
            message: res.reason || 'This username is already taken.',
          });
        }
      });
    }, 320);
    return () => window.clearTimeout(timer);
  }, [regUsername, authModalMode, checkUsernameAvailability]);

  if (!authModalOpen) return null;

  const activeError = localError || authError;

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setNotice(null);
    const res = await signInWithEmail({ email: loginEmail, password: loginPassword });
    if (res.ok && res.needsVerification) {
      setNotice('Please verify your email address before accessing your ANIVORA profile.');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setNotice(null);
    const res = await registerWithEmail({
      email: regEmail,
      username: regUsername,
      displayName: regDisplayName || regUsername,
      password: regPassword,
      confirmPassword: regConfirm,
      acceptedTerms,
    });
    if (res.ok && res.needsVerification) {
      setNotice(`Verification link sent to ${regEmail.trim()}. Check your inbox to activate your profile.`);
    }
  };

  const handleForgotSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setNotice(null);
    const res = await requestPasswordReset(forgotEmail);
    if (res.ok) {
      setNotice(res.message);
    } else {
      setLocalError(res.message);
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLocalError(null);
    setNotice(null);
    if (resetNewPassword !== resetConfirmPassword) {
      setLocalError('Passwords do not match.');
      return;
    }
    const code = pendingActionCode?.oobCode || '';
    const res = await completePasswordReset(code, resetNewPassword);
    if (res.ok) {
      setNotice(res.message);
      setResetNewPassword('');
      setResetConfirmPassword('');
      setAuthModalMode('signin');
    } else {
      setLocalError(res.message);
    }
  };

  const passwordRules = [
    { label: '8+ characters', met: regPassword.length >= 8 },
    { label: 'Uppercase letter', met: /[A-Z]/.test(regPassword) },
    { label: 'Lowercase letter', met: /[a-z]/.test(regPassword) },
    { label: 'Number', met: /[0-9]/.test(regPassword) },
  ];

  const renderTitle = () => {
    if (authModalMode === 'register') return 'Create ANIVORA Account';
    if (authModalMode === 'forgot') return 'Recover Password';
    if (authModalMode === 'reset') return 'Set New Password';
    if (authModalMode === 'verify') return 'Verify Your Email';
    if (firebaseUser && isEmailVerified) return 'Account & Session';
    return 'Sign In to ANIVORA';
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="anivora-auth-title"
    >
      <div className="relative w-full max-w-md bg-[#101018] border border-white/10 rounded-xl p-6 space-y-4 shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-4 border-b border-white/[0.07] pb-4">
          <div className="flex items-center gap-3.5">
            <img
              src={ANIVORA_ASSETS.officialLogo}
              alt="ANIVORA official logo"
              className="w-11 h-11 rounded-xl bg-black border border-white/15 object-contain shrink-0"
            />
            <div className="space-y-0.5">
              <p className="text-xs font-medium text-[#FF3655]">ANIVORA Account Access</p>
              <h2 id="anivora-auth-title" className="font-display text-lg font-bold text-[#F5F5F7]">
                {renderTitle()}
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            aria-label="Close sign-in dialog"
            className="p-1.5 rounded-lg text-[#A1A1AA] hover:text-[#F5F5F7] hover:bg-[#171720] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Mode Switch Tabs when unauthenticated */}
        {!firebaseUser && (authModalMode === 'signin' || authModalMode === 'register') && (
          <div className="grid grid-cols-2 gap-1.5 bg-[#08080D] p-1 rounded-lg border border-white/[0.07]">
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setAuthModalMode('signin');
              }}
              className={`py-2 rounded-md text-xs font-medium transition-colors ${
                authModalMode === 'signin'
                  ? 'bg-[#B11226] text-[#F5F5F7]'
                  : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                clearAuthError();
                setAuthModalMode('register');
              }}
              className={`py-2 rounded-md text-xs font-medium transition-colors ${
                authModalMode === 'register'
                  ? 'bg-[#B11226] text-[#F5F5F7]'
                  : 'text-[#A1A1AA] hover:text-[#F5F5F7]'
              }`}
            >
              Create Account
            </button>
          </div>
        )}

        {notice && (
          <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-lg p-3 flex items-start gap-2.5 text-xs text-emerald-100">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <p className="flex-1 leading-relaxed">{notice}</p>
          </div>
        )}

        {activeError && (
          <div className="bg-[#230910] border border-[#E21B3C]/50 rounded-lg p-3.5 flex items-start gap-2.5 text-xs text-[#F5F5F7]">
            <AlertCircle className="w-4 h-4 text-[#FF3655] shrink-0 mt-0.5" />
            <div className="flex-1 space-y-1">
              <p className="font-medium">Action could not complete</p>
              <p className="text-[#A1A1AA] leading-relaxed">{activeError}</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setLocalError(null);
                clearAuthError();
              }}
              aria-label="Dismiss error"
              className="text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* VERIFY EMAIL PENDING GATE */}
        {firebaseUser && (!isEmailVerified || authModalMode === 'verify') && (
          <div className="space-y-4">
            <div className="bg-[#171720] border border-[#E21B3C]/40 rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#FF3655]">
                  <MailCheck className="w-4 h-4" />
                  Email Verification Required
                </span>
                <span className="text-[11px] font-mono text-amber-400">Pending</span>
              </div>
              <p className="text-xs text-[#F5F5F7] break-all font-medium">
                {firebaseUser.email}
              </p>
              <p className="text-xs text-[#A1A1AA] leading-relaxed">
                Open the verification link we sent to your inbox. Once confirmed, click{' '}
                <span className="text-[#F5F5F7] font-medium">I&apos;ve Verified — Continue</span>{' '}
                to create your synced ANIVORA profile.
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={authLoading}
                onClick={async () => {
                  setLocalError(null);
                  const res = await refreshVerificationStatus();
                  if (!res.verified && res.message) {
                    setLocalError(res.message);
                  }
                }}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-60 text-xs font-medium text-[#F5F5F7] transition-colors"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${authLoading ? 'animate-spin' : ''}`} />
                I&apos;ve Verified — Continue
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={async () => {
                    setLocalError(null);
                    const res = await resendVerificationEmail();
                    if (res.ok) setNotice(res.message);
                    else setLocalError(res.message);
                  }}
                  className="px-3 py-2 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-xs text-[#F5F5F7] disabled:opacity-60"
                >
                  Resend Email
                </button>
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={async () => {
                    await signOut();
                    setAuthModalMode('signin');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Sign Out
                </button>
              </div>
            </div>
          </div>
        )}

        {/* SIGNED IN & VERIFIED SESSION */}
        {firebaseUser && isEmailVerified && authModalMode === 'session' && (
          <div className="space-y-4">
            <div className="bg-[#171720] border border-white/[0.07] rounded-lg p-4 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-[#A1A1AA]">Signed-in Email</span>
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#F5F5F7]">
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  Verified
                </span>
              </div>
              <p className="text-sm font-medium text-[#F5F5F7] break-all">
                {firebaseUser.email || 'ANIVORA Member'}
              </p>
              <p className="text-xs text-[#A1A1AA] tabular-nums">
                {userPublic?.displayName || userPublic?.username || 'Member'} (@
                {userPublic?.username || 'member'}) ·{' '}
                {isPrimaryAdmin
                  ? 'Primary Super Admin'
                  : isAdmin
                  ? userPublic?.role || 'Admin'
                  : 'Standard Member'}
                {userPublic ? ` · Level ${userPublic.level}` : ''}
              </p>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signIn(true)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-60 text-xs font-medium text-[#F5F5F7] transition-colors whitespace-nowrap"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${authLoading ? 'animate-spin' : ''}`} />
                Switch Google Account
              </button>
              <button
                type="button"
                disabled={authLoading}
                onClick={async () => {
                  await signOut();
                  closeAuthModal();
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 text-xs font-medium text-[#F5F5F7] transition-colors whitespace-nowrap shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sign Out
              </button>
            </div>
          </div>
        )}

        {/* RESET PASSWORD FROM OOB ACTION LINK */}
        {!firebaseUser && authModalMode === 'reset' && (
          <form onSubmit={handleResetSubmit} className="space-y-3.5">
            {resetCodeChecking ? (
              <div className="py-6 text-center text-xs text-[#A1A1AA]">
                Validating password reset link...
              </div>
            ) : resetCodeError ? (
              <div className="space-y-3">
                <p className="text-xs text-[#FF3655] bg-[#230910] border border-[#E21B3C]/40 rounded-lg p-3">
                  {resetCodeError}
                </p>
                <button
                  type="button"
                  onClick={() => setAuthModalMode('forgot')}
                  className="w-full py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] text-xs font-medium text-[#F5F5F7]"
                >
                  Request a New Reset Link
                </button>
              </div>
            ) : (
              <>
                {resetEmailLabel && (
                  <p className="text-xs text-[#A1A1AA]">
                    Resetting password for <span className="text-[#F5F5F7] font-medium">{resetEmailLabel}</span>
                  </p>
                )}
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">New Password</label>
                  <div className="relative">
                    <input
                      type={showResetPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="At least 8 chars, upper, lower, number"
                      className="w-full bg-[#171720] border border-white/10 rounded-lg pl-3 pr-9 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPw((s) => !s)}
                      aria-label={showResetPw ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#F5F5F7]"
                    >
                      {showResetPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">Confirm New Password</label>
                  <input
                    type={showResetPw ? 'text' : 'password'}
                    required
                    minLength={8}
                    value={resetConfirmPassword}
                    onChange={(e) => setResetConfirmPassword(e.target.value)}
                    placeholder="Re-enter your new password"
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                  />
                </div>
                <button
                  type="submit"
                  disabled={authLoading || Boolean(validatePasswordStrength(resetNewPassword))}
                  className="w-full py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-60 text-xs font-medium text-[#F5F5F7]"
                >
                  {authLoading ? 'Updating Password...' : 'Confirm Password Reset'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => setAuthModalMode('signin')}
              className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
          </form>
        )}

        {/* FORGOT PASSWORD REQUEST */}
        {!firebaseUser && authModalMode === 'forgot' && (
          <form onSubmit={handleForgotSubmit} className="space-y-4">
            <p className="text-xs text-[#A1A1AA] leading-relaxed">
              Enter your registered email address and we will send a time-limited link to reset your password.
            </p>
            <div>
              <label className="block text-xs text-[#A1A1AA] mb-1">Email Address</label>
              <input
                type="email"
                required
                value={forgotEmail}
                onChange={(e) => setForgotEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
              />
            </div>
            <button
              type="submit"
              disabled={authLoading}
              className="w-full inline-flex items-center justify-center gap-2 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-60 text-xs font-medium text-[#F5F5F7]"
            >
              <KeyRound className="w-3.5 h-3.5" />
              {authLoading ? 'Sending Reset Email...' : 'Send Password Reset Email'}
            </button>
            <button
              type="button"
              onClick={() => setAuthModalMode('signin')}
              className="inline-flex items-center gap-1.5 text-xs text-[#A1A1AA] hover:text-[#F5F5F7]"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Sign In
            </button>
          </form>
        )}

        {/* SIGN IN VIEW */}
        {!firebaseUser && authModalMode === 'signin' && (
          <div className="space-y-4">
            <form onSubmit={handleLoginSubmit} className="space-y-3">
              <div>
                <label className="block text-xs text-[#A1A1AA] mb-1">Email Address</label>
                <input
                  type="email"
                  required
                  autoComplete="email"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs text-[#A1A1AA]">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setForgotEmail(loginEmail);
                      clearAuthError();
                      setAuthModalMode('forgot');
                    }}
                    className="text-[11px] text-[#FF3655] hover:underline"
                  >
                    Forgot Password?
                  </button>
                </div>
                <div className="relative">
                  <input
                    type={showLoginPw ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full bg-[#171720] border border-white/10 rounded-lg pl-3 pr-9 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPw((s) => !s)}
                    aria-label={showLoginPw ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#F5F5F7]"
                  >
                    {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authLoading}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-60 text-sm font-medium text-[#F5F5F7] transition-colors"
              >
                <LogIn className="w-4 h-4" />
                {authLoading ? 'Signing In...' : 'Sign In with Email'}
              </button>
            </form>

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-white/[0.08]" />
              <span className="shrink-0 px-3 text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                or
              </span>
              <div className="flex-grow border-t border-white/[0.08]" />
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signIn(false)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 disabled:opacity-60 text-xs font-medium text-[#F5F5F7] transition-colors"
              >
                <UserCheck className="w-4 h-4 text-[#E21B3C]" />
                {authLoading ? 'Waiting for Google Sign-In...' : 'Continue with Google'}
              </button>

              <button
                type="button"
                disabled={authLoading}
                onClick={() => void signIn(true)}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-transparent hover:bg-[#171720] border border-white/[0.06] disabled:opacity-60 text-[11px] font-medium text-[#A1A1AA] hover:text-[#F5F5F7] transition-colors"
              >
                <Shield className="w-3.5 h-3.5" />
                Choose a Specific Google Account
              </button>
            </div>
          </div>
        )}

        {/* REGISTRATION VIEW */}
        {!firebaseUser && authModalMode === 'register' && (
          <div className="space-y-4">
            {!systemSettings.registrationsEnabled ? (
              <div className="bg-[#230910] border border-[#E21B3C]/40 rounded-lg p-4 text-xs text-[#F5F5F7] space-y-2">
                <p className="font-semibold">Registrations Temporarily Paused</p>
                <p className="text-[#A1A1AA]">
                  New account sign-ups are currently disabled by platform administrators. Existing members can sign in normally.
                </p>
              </div>
            ) : (
              <form onSubmit={handleRegisterSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">Email Address</label>
                  <input
                    type="email"
                    required
                    autoComplete="email"
                    value={regEmail}
                    onChange={(e) => setRegEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">Username</label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={24}
                      value={regUsername}
                      onChange={(e) => setRegUsername(e.target.value)}
                      placeholder="crimson_ronin"
                      className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A1A1AA] mb-1">
                      Display Name <span className="text-[10px]">(optional)</span>
                    </label>
                    <input
                      type="text"
                      maxLength={40}
                      value={regDisplayName}
                      onChange={(e) => setRegDisplayName(e.target.value)}
                      placeholder="Kenji Sato"
                      className="w-full bg-[#171720] border border-white/10 rounded-lg px-3 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                    />
                  </div>
                </div>

                {usernameStatus.state !== 'idle' && (
                  <p
                    className={`text-[11px] ${
                      usernameStatus.state === 'available'
                        ? 'text-emerald-400'
                        : usernameStatus.state === 'checking'
                        ? 'text-[#A1A1AA]'
                        : 'text-[#FF3655]'
                    }`}
                  >
                    {usernameStatus.message}
                  </p>
                )}

                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">Password</label>
                  <div className="relative">
                    <input
                      type={showRegPw ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={regPassword}
                      onChange={(e) => setRegPassword(e.target.value)}
                      placeholder="Create a strong password"
                      className="w-full bg-[#171720] border border-white/10 rounded-lg pl-3 pr-9 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPw((s) => !s)}
                      aria-label={showRegPw ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#F5F5F7]"
                    >
                      {showRegPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-1 pt-1.5">
                    {passwordRules.map((rule) => (
                      <span
                        key={rule.label}
                        className={`inline-flex items-center gap-1 text-[10px] ${
                          rule.met ? 'text-emerald-400' : 'text-[#A1A1AA]'
                        }`}
                      >
                        <Check className="w-3 h-3" />
                        {rule.label}
                      </span>
                    ))}
                  </div>
                </div>

                <div>
                  <label className="block text-xs text-[#A1A1AA] mb-1">Confirm Password</label>
                  <div className="relative">
                    <input
                      type={showRegConfirm ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete="new-password"
                      value={regConfirm}
                      onChange={(e) => setRegConfirm(e.target.value)}
                      placeholder="Confirm your password"
                      className="w-full bg-[#171720] border border-white/10 rounded-lg pl-3 pr-9 py-2 text-sm text-[#F5F5F7] focus:outline-none focus:border-[#E21B3C]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegConfirm((s) => !s)}
                      aria-label={showRegConfirm ? 'Hide password' : 'Show password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#A1A1AA] hover:text-[#F5F5F7]"
                    >
                      {showRegConfirm ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                  {regConfirm && regPassword !== regConfirm && (
                    <p className="text-[11px] text-[#FF3655] mt-1">Passwords do not match.</p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="flex items-start gap-2 text-xs text-[#A1A1AA] cursor-pointer">
                    <input
                      type="checkbox"
                      checked={acceptedTerms}
                      onChange={(e) => setAcceptedTerms(e.target.checked)}
                      className="accent-[#E21B3C] mt-0.5"
                    />
                    <span>
                      I accept the{' '}
                      <button
                        type="button"
                        onClick={() => setShowTermsNote((v) => !v)}
                        className="text-[#FF3655] hover:underline"
                      >
                        ANIVORA Terms &amp; Community Guidelines
                      </button>
                      .
                    </span>
                  </label>
                  {showTermsNote && (
                    <div className="bg-[#171720] border border-white/[0.06] rounded-lg p-2.5 text-[11px] text-[#A1A1AA] leading-relaxed">
                      By registering an ANIVORA account, you agree to maintain respectful community conduct, protect household profile credentials, and respect licensed media rules. You can export or delete your account data anytime from Account Settings.
                    </div>
                  )}
                </div>

                <button
                  type="submit"
                  disabled={
                    authLoading ||
                    usernameStatus.state === 'taken' ||
                    usernameStatus.state === 'invalid' ||
                    !acceptedTerms
                  }
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#B11226] hover:bg-[#E21B3C] disabled:opacity-50 text-sm font-medium text-[#F5F5F7] transition-colors"
                >
                  <UserPlus className="w-4 h-4" />
                  {authLoading ? 'Creating Account...' : 'Create Account'}
                </button>
              </form>
            )}

            <div className="relative flex items-center py-0.5">
              <div className="flex-grow border-t border-white/[0.08]" />
              <span className="shrink-0 px-3 text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                or
              </span>
              <div className="flex-grow border-t border-white/[0.08]" />
            </div>

            <button
              type="button"
              disabled={authLoading}
              onClick={() => void signIn(false)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#171720] hover:bg-[#1E1E2A] border border-white/10 disabled:opacity-60 text-xs font-medium text-[#F5F5F7] transition-colors"
            >
              <UserCheck className="w-4 h-4 text-[#E21B3C]" />
              Quick Sign Up with Google
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
