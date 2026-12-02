import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { ArrowLeft, CheckCircle2, Mail, RefreshCw, ShieldCheck } from 'lucide-react';
import { auth, googleProvider } from '../firebase';

type AuthScreen = 'welcome' | 'login' | 'signup' | 'forgot';

interface AuthFlowProps {
  unverifiedUser?: User | null;
  onRefreshUser?: () => Promise<void>;
}

function mapAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  if (code === 'auth/operation-not-allowed') {
    return 'Email/Password sign-in is not yet enabled in Firebase Console (Authentication > Sign-in method). Please enable it or use Continue with Google below.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'Incorrect email or password. Please check your credentials and try again.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'An account with this email already exists. Try signing in instead.';
  }
  if (code === 'auth/weak-password') {
    return 'Password should be at least 6 characters long.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before finishing.';
  }
  if (code === 'auth/too-many-requests') {
    return 'Too many attempts. Please wait a moment and try again.';
  }
  return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
}

export const AuthFlow: React.FC<AuthFlowProps> = ({ unverifiedUser, onRefreshUser }) => {
  const [screen, setScreen] = useState<AuthScreen>('welcome');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const handleGoogleSignIn = async () => {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleSignup = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    setLoading(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (fullName.trim()) {
        await updateProfile(cred.user, { displayName: fullName.trim() });
      }
      await sendEmailVerification(cred.user);
      setNotice('Verification link sent to your email.');
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setNotice('');
    if (!email.trim()) {
      setError('Enter your registered email address.');
      return;
    }
    setLoading(true);
    try {
      await sendPasswordResetEmail(auth, email.trim());
      setNotice('Password reset link sent. Check your inbox and spam folder.');
    } catch (err) {
      setError(mapAuthError(err));
    } finally {
      setLoading(false);
    }
  };

  // Email verification gate when user signed up with email/password
  if (unverifiedUser) {
    return (
      <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0B1220] flex items-center justify-center p-4 sm:p-6">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-sm">
          <div className="w-12 h-12 rounded-xl bg-[#6C5CE7]/12 text-[#6C5CE7] flex items-center justify-center">
            <Mail className="w-6 h-6" />
          </div>
          <h1 className="mt-5 text-2xl font-bold text-[#0F1E3D] dark:text-white tracking-tight">
            Verify your email
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
            To keep your receipts and warranty documents private, please verify{' '}
            <span className="font-semibold text-slate-900 dark:text-white">{unverifiedUser.email}</span>{' '}
            using the link we sent to your inbox.
          </p>

          {error && (
            <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
              {error}
            </div>
          )}
          {notice && (
            <div className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3 text-xs text-emerald-700 dark:text-emerald-300">
              {notice}
            </div>
          )}

          <div className="mt-6 space-y-3">
            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                setLoading(true);
                setError('');
                try {
                  await onRefreshUser?.();
                } catch (err) {
                  setError(mapAuthError(err));
                } finally {
                  setLoading(false);
                }
              }}
              className="w-full min-h-[46px] rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-sm font-semibold flex items-center justify-center gap-2 hover:opacity-95 transition-opacity disabled:opacity-60"
            >
              <RefreshCw className="w-4 h-4" />
              I have verified — Continue
            </button>
            <button
              type="button"
              disabled={loading}
              onClick={async () => {
                setLoading(true);
                setError('');
                setNotice('');
                try {
                  await sendEmailVerification(unverifiedUser);
                  setNotice('Verification email resent.');
                } catch (err) {
                  setError(mapAuthError(err));
                } finally {
                  setLoading(false);
                }
              }}
              className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors"
            >
              Resend verification email
            </button>
            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full min-h-[44px] rounded-xl text-sm font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200 transition-colors"
            >
              Sign out or use another account
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F5F7FA] dark:bg-[#0B1220] flex flex-col justify-center p-4 sm:p-8">
      <div className="mx-auto w-full max-w-5xl grid grid-cols-1 lg:grid-cols-2 gap-6 lg:gap-10 items-stretch">
        {/* Left Editorial / Product Showcase Column */}
        <div className="rounded-3xl bg-[#0F1E3D] text-white p-6 sm:p-10 flex flex-col justify-between overflow-hidden">
          <div>
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#6C5CE7] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-white" />
              </div>
              <span className="font-display text-xl font-bold tracking-tight">DueWise</span>
            </div>

            <h1 className="mt-8 text-3xl sm:text-4xl font-bold tracking-tight leading-tight text-balance">
              Every purchase bill and warranty card, organized automatically.
            </h1>
            <p className="mt-3 text-sm sm:text-base text-slate-300 leading-relaxed max-w-md">
              Snap a GST invoice or upload a PDF warranty certificate. DueWise extracts purchase dates, calculates expiry dates, and reminds you before coverage runs out.
            </p>
          </div>

          <div className="mt-8">
            <div className="overflow-hidden rounded-2xl border border-white/10 bg-slate-900/40 aspect-[4/3]">
              <img
                src="/src/assets/images/welcome_vault_hero_1796209538489.jpg"
                alt="Smartphone scanning a retail invoice next to a navy warranty folder"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>

            <div className="mt-5 grid grid-cols-3 gap-3 text-xs text-slate-300">
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#7C6AF2] shrink-0" />
                <span>AI bill scan</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#7C6AF2] shrink-0" />
                <span>Expiry alerts</span>
              </div>
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-[#7C6AF2] shrink-0" />
                <span>Private vault</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Interactive Auth Card */}
        <div className="rounded-3xl bg-white dark:bg-[#131C31] border border-slate-200 dark:border-slate-800 p-6 sm:p-10 flex flex-col justify-center shadow-sm">
          {screen === 'welcome' && (
            <div>
              <h2 className="text-2xl font-bold text-[#0F1E3D] dark:text-white tracking-tight">
                Welcome to DueWise
              </h2>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">
                Sign in to sync your receipts, warranty cards, and expiry reminders securely across devices.
              </p>

              {error && (
                <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="mt-7 space-y-3">
                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="w-full min-h-[48px] rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-sm font-semibold px-4 flex items-center justify-center gap-3 hover:opacity-95 transition-opacity disabled:opacity-60"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#FFFFFF"
                      d="M21.35 11.1h-9.17v2.98h5.27c-.23 1.24-.92 2.29-1.96 2.99v2.49h3.17c1.86-1.71 2.93-4.23 2.93-7.21 0-.7-.06-1.37-.24-1.25z"
                    />
                    <path
                      fill="#E2E8F0"
                      d="M12.18 21.5c2.65 0 4.88-.88 6.51-2.38l-3.17-2.49c-.88.59-2 .94-3.34.94-2.57 0-4.74-1.73-5.52-4.06H3.38v2.56c1.62 3.22 4.96 5.43 8.8 5.43z"
                    />
                    <path
                      fill="#CBD5E1"
                      d="M6.66 13.51c-.2-.59-.31-1.22-.31-1.88s.11-1.29.31-1.88V7.19H3.38A9.85 9.85 0 0 0 2.33 11.63c0 1.59.38 3.1 1.05 4.44l3.28-2.56z"
                    />
                    <path
                      fill="#FFFFFF"
                      d="M12.18 5.69c1.44 0 2.74.5 3.76 1.47l2.82-2.82C17.05 2.75 14.83 1.77 12.18 1.77c-3.84 0-7.18 2.21-8.8 5.42l3.28 2.56c.78-2.33 2.95-4.06 5.52-4.06z"
                    />
                  </svg>
                  {loading ? 'Signing in...' : 'Continue with Google'}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setScreen('signup');
                  }}
                  className="w-full min-h-[48px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800/40 text-slate-900 dark:text-white text-sm font-semibold hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
                >
                  Create account with email
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setError('');
                    setNotice('');
                    setScreen('login');
                  }}
                  className="w-full min-h-[44px] rounded-xl text-sm font-medium text-[#6C5CE7] dark:text-[#9F95FF] hover:underline"
                >
                  Already have an account? Sign in
                </button>
              </div>
            </div>
          )}

          {screen === 'login' && (
            <form onSubmit={handleLogin}>
              <button
                type="button"
                onClick={() => setScreen('welcome')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white min-h-[40px]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <h2 className="mt-2 text-2xl font-bold text-[#0F1E3D] dark:text-white">
                Sign in to DueWise
              </h2>

              {error && (
                <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Email address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
                  />
                </div>
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="block text-xs font-medium text-slate-700 dark:text-slate-300">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setNotice('');
                        setScreen('forgot');
                      }}
                      className="text-xs font-medium text-[#6C5CE7] dark:text-[#9F95FF] hover:underline"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <input
                    type="password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-60"
                >
                  {loading ? 'Signing in...' : 'Sign In'}
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  Continue with Google instead
                </button>

                <p className="text-center text-xs text-slate-500 dark:text-slate-400">
                  New to DueWise?{' '}
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setScreen('signup');
                    }}
                    className="font-semibold text-[#6C5CE7] dark:text-[#9F95FF] hover:underline"
                  >
                    Create an account
                  </button>
                </p>
              </div>
            </form>
          )}

          {screen === 'signup' && (
            <form onSubmit={handleSignup}>
              <button
                type="button"
                onClick={() => setScreen('welcome')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white min-h-[40px]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back
              </button>
              <h2 className="mt-2 text-2xl font-bold text-[#0F1E3D] dark:text-white">
                Create your account
              </h2>

              {error && (
                <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}

              <div className="mt-5 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Full name
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Aarav Sharma"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Email address
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Password (min. 6 characters)
                  </label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create a strong password"
                    className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
                  />
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-60"
                >
                  {loading ? 'Creating account...' : 'Create Free Account'}
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={handleGoogleSignIn}
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800/60"
                >
                  Continue with Google instead
                </button>
              </div>
            </form>
          )}

          {screen === 'forgot' && (
            <form onSubmit={handleForgotPassword}>
              <button
                type="button"
                onClick={() => setScreen('login')}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white min-h-[40px]"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Sign In
              </button>
              <h2 className="mt-2 text-2xl font-bold text-[#0F1E3D] dark:text-white">
                Reset password
              </h2>
              <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-300">
                Enter your email address and we will send you a password reset link.
              </p>

              {error && (
                <div className="mt-4 rounded-xl bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 p-3 text-xs text-red-700 dark:text-red-300">
                  {error}
                </div>
              )}
              {notice && (
                <div className="mt-4 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 p-3 text-xs text-emerald-700 dark:text-emerald-300">
                  {notice}
                </div>
              )}

              <div className="mt-5 space-y-4">
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[44px] rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#6C5CE7]"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[48px] rounded-xl bg-[#0F1E3D] dark:bg-[#6C5CE7] text-white text-sm font-semibold hover:opacity-95 transition-opacity disabled:opacity-60"
                >
                  {loading ? 'Sending...' : 'Send Reset Link'}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};
