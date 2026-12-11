import {
  ArrowLeft,
  CheckCircle2,
  Loader2,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type ClipboardEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react';
import { AppLogo } from '../components/AppLogo';
import { useApp } from '../context/AppContext';
import { apiRequest } from '../lib/api';
import { confirmPhoneOtp, sendPhoneOtp } from '../lib/firebaseAuth';
import { formatMobileDisplay } from '../lib/gameConstants';
import type { UserProfile } from '../types';

type AuthProgressStage =
  | 'idle'
  | 'verifying_device'
  | 'verifying_otp'
  | 'waking_server';

const RESEND_COOLDOWN_SECONDS = 30;

export function AuthScreen() {
  const { completeAuth } = useApp();

  const [step, setStep] = useState<'mobile' | 'otp'>('mobile');
  const [mobileDigits, setMobileDigits] = useState('');
  const [verificationId, setVerificationId] = useState('');
  const [otpDigits, setOtpDigits] = useState<string[]>([
    '',
    '',
    '',
    '',
    '',
    '',
  ]);
  const [resendTimer, setResendTimer] = useState(0);
  const [loading, setLoading] = useState(false);
  const [progressStage, setProgressStage] = useState<AuthProgressStage>('idle');
  const [error, setError] = useState<string | null>(null);

  const otpInputsRef = useRef<Array<HTMLInputElement | null>>([]);
  const isMountedRef = useRef(true);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (resendTimer <= 0) return;
    const id = window.setInterval(() => {
      setResendTimer((t) => (t <= 1 ? 0 : t - 1));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendTimer]);

  useEffect(() => {
    if (step === 'otp') {
      window.setTimeout(() => {
        otpInputsRef.current[0]?.focus();
      }, 60);
    }
  }, [step]);

  const isValidMobile = /^[6-9]\d{9}$/.test(mobileDigits);

  const exchangeFirebaseToken = useCallback(
    async (idToken: string) => {
      const wakeTimer = window.setTimeout(() => {
        if (isMountedRef.current) {
          setProgressStage('waking_server');
        }
      }, 3000);

      try {
        const res = await apiRequest<{
          token: string;
          user: UserProfile;
          isNewUser: boolean;
        }>('/api/auth/firebase-login', {
          method: 'POST',
          body: JSON.stringify({ idToken }),
        });
        completeAuth(res.token, res.user);
      } finally {
        window.clearTimeout(wakeTimer);
      }
    },
    [completeAuth],
  );

  const handleSendOtp = async (e?: FormEvent, isResend = false) => {
    e?.preventDefault();
    setError(null);

    if (!isValidMobile) {
      setError('Enter a valid 10-digit Indian mobile number.');
      return;
    }

    setLoading(true);
    setProgressStage('verifying_device');
    try {
      const result = await sendPhoneOtp(mobileDigits, {
        resend: isResend,
        onAutoVerified: async (idToken) => {
          if (!isMountedRef.current) return;
          setLoading(true);
          setProgressStage('verifying_otp');
          try {
            await exchangeFirebaseToken(idToken);
          } catch (err) {
            if (isMountedRef.current) {
              setError(
                err instanceof Error
                  ? err.message
                  : 'Failed to complete verification.',
              );
            }
          } finally {
            if (isMountedRef.current) {
              setLoading(false);
              setProgressStage('idle');
            }
          }
        },
        onAutoVerifyError: (message) => {
          if (isMountedRef.current) {
            setError(message);
          }
        },
      });

      if (result.status === 'auto_verified') {
        setProgressStage('verifying_otp');
        await exchangeFirebaseToken(result.idToken);
        return;
      }

      setVerificationId(result.verificationId);
      setResendTimer(RESEND_COOLDOWN_SECONDS);
      setOtpDigits(['', '', '', '', '', '']);
      setStep('otp');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not send SMS verification code.',
      );
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
        setProgressStage('idle');
      }
    }
  };

  const handleVerifyOtp = async (e?: FormEvent, forcedCode?: string) => {
    e?.preventDefault();
    setError(null);
    const code = forcedCode ?? otpDigits.join('');
    if (!/^\d{6}$/.test(code)) {
      setError('Enter the 6-digit SMS code.');
      return;
    }

    setLoading(true);
    setProgressStage('verifying_otp');
    try {
      const idToken = await confirmPhoneOtp(verificationId, code);
      await exchangeFirebaseToken(idToken);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'OTP verification failed.',
      );
    } finally {
      if (isMountedRef.current) {
        setLoading(false);
        setProgressStage('idle');
      }
    }
  };

  const handleOtpChange = (index: number, rawValue: string) => {
    const clean = rawValue.replace(/\D/g, '');
    if (!clean) {
      const next = [...otpDigits];
      next[index] = '';
      setOtpDigits(next);
      return;
    }

    // Handle multi-digit paste/autofill inside single cell
    if (clean.length > 1) {
      const chars = clean.slice(0, 6).split('');
      const next = ['', '', '', '', '', ''];
      chars.forEach((c, idx) => {
        next[idx] = c;
      });
      setOtpDigits(next);
      const focusIdx = Math.min(chars.length, 5);
      otpInputsRef.current[focusIdx]?.focus();
      setError(null);
      return;
    }

    const next = [...otpDigits];
    next[index] = clean;
    setOtpDigits(next);
    setError(null);

    if (index < 5) {
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otpDigits[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    pasted.split('').forEach((c, idx) => {
      next[idx] = c;
    });
    setOtpDigits(next);
    const focusIdx = Math.min(pasted.length, 5);
    otpInputsRef.current[focusIdx]?.focus();
  };

  return (
    <div className="flex min-h-dvh flex-col justify-between px-5 py-8">
      {/* Hidden reCAPTCHA container for Firebase Web SDK fallback */}
      <div id="recaptcha-container" className="hidden" />

      {/* Brand Header */}
      <div className="pt-4">
        <div className="mb-6 flex justify-center">
          <AppLogo size="lg" showText subtitle="Predict • Rank • Win" />
        </div>

        {/* Feature Pill Strip */}
        <div className="mb-8 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-2.5">
            <p className="text-[11px] font-bold text-emerald-400">Up to 2.1x</p>
            <p className="text-[10px] text-zinc-400">Gold Rank Boost</p>
          </div>
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-2.5">
            <p className="text-[11px] font-bold text-fuchsia-400">4.5x</p>
            <p className="text-[10px] text-zinc-400">Violet Payout</p>
          </div>
          <div className="rounded-2xl border border-zinc-800/80 bg-zinc-900/60 p-2.5">
            <p className="text-[11px] font-bold text-rose-400">SHA-256</p>
            <p className="text-[10px] text-zinc-400">Provably Fair</p>
          </div>
        </div>

        {/* Unified Auth Card */}
        <div className="rounded-3xl border border-zinc-800 bg-zinc-900/80 p-5 shadow-2xl backdrop-blur">
          {step === 'mobile' ? (
            <form onSubmit={(e) => void handleSendOtp(e, false)} className="space-y-4">
              <div>
                <h2 className="text-lg font-bold text-white">
                  Continue with Mobile
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Instant SMS verification or automatic account creation — no
                  password needed.
                </p>
              </div>

              <div>
                <label
                  htmlFor="mobile-input"
                  className="mb-1.5 block text-xs font-medium text-zinc-300"
                >
                  Mobile Number
                </label>
                <div className="flex items-center overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 transition focus-within:border-emerald-500">
                  <div className="flex items-center gap-1.5 border-r border-zinc-800 bg-zinc-900/60 px-3.5 py-3.5 text-sm font-bold text-zinc-200">
                    <span>🇮🇳</span>
                    <span className="font-mono-num">+91</span>
                  </div>
                  <input
                    id="mobile-input"
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    autoFocus
                    value={mobileDigits}
                    onChange={(e) => {
                      const val = e.target.value.replace(/\D/g, '').slice(0, 10);
                      setMobileDigits(val);
                      setError(null);
                    }}
                    placeholder="98765 43210"
                    className="font-mono-num w-full bg-transparent px-3.5 py-3.5 text-base font-semibold tracking-wider text-white outline-none placeholder:text-zinc-600"
                  />
                  <Smartphone className="mr-3.5 h-4 w-4 shrink-0 text-zinc-500" />
                </div>
              </div>

              {error && (
                <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || !isValidMobile}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 py-3.5 text-sm font-extrabold text-zinc-950 shadow-[0_0_24px_-4px_rgba(16,185,129,0.6)] transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {progressStage === 'waking_server'
                      ? 'Waking game server...'
                      : progressStage === 'verifying_otp'
                        ? 'Signing in...'
                        : 'Verifying device...'}
                  </>
                ) : (
                  'Send OTP'
                )}
              </button>

              {loading && (
                <p className="text-center text-[11px] text-zinc-400">
                  {progressStage === 'waking_server'
                    ? 'Waking game server...'
                    : 'Verifying device...'}
                </p>
              )}
            </form>
          ) : (
            <form onSubmit={(e) => void handleVerifyOtp(e)} className="space-y-4">
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => {
                    setStep('mobile');
                    setError(null);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-medium text-zinc-400 hover:text-white"
                >
                  <ArrowLeft className="h-3.5 w-3.5" /> Change Number
                </button>
                <span className="font-mono-num text-xs font-semibold text-emerald-400">
                  {formatMobileDisplay(mobileDigits)}
                </span>
              </div>

              <div>
                <h2 className="text-lg font-bold text-white">Enter 6-Digit OTP</h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Enter the 6-digit SMS code sent to{' '}
                  <span className="font-mono-num font-medium text-zinc-200">
                    {formatMobileDisplay(mobileDigits)}
                  </span>
                </p>
              </div>

              {/* 6-digit auto-focus boxes */}
              <div className="grid grid-cols-6 gap-2">
                {otpDigits.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpInputsRef.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                    maxLength={6}
                    value={digit}
                    onChange={(e) => handleOtpChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    onPaste={handleOtpPaste}
                    aria-label={`OTP digit ${idx + 1}`}
                    className="font-mono-num h-12 w-full rounded-xl border border-zinc-800 bg-zinc-950 text-center text-lg font-bold text-white outline-none transition focus:border-emerald-400 focus:ring-2 focus:ring-emerald-500/20"
                  />
                ))}
              </div>

              {error && (
                <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loading || otpDigits.join('').length !== 6}
                className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 py-3.5 text-sm font-extrabold text-zinc-950 shadow-[0_0_24px_-4px_rgba(16,185,129,0.6)] transition hover:brightness-105 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45"
              >
                {loading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {progressStage === 'waking_server'
                      ? 'Waking game server...'
                      : 'Verifying...'}
                  </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" /> Verify & Continue
                  </>
                )}
              </button>

              {loading && (
                <p className="text-center text-[11px] text-zinc-400">
                  {progressStage === 'waking_server'
                    ? 'Waking game server...'
                    : 'Verifying SMS code...'}
                </p>
              )}

              <div className="flex items-center justify-center pt-1 text-xs">
                {resendTimer > 0 ? (
                  <span className="font-mono-num text-zinc-500">
                    Resend OTP in {resendTimer}s
                  </span>
                ) : (
                  <button
                    type="button"
                    disabled={loading}
                    onClick={() => void handleSendOtp(undefined, true)}
                    className="font-semibold text-emerald-400 hover:text-emerald-300"
                  >
                    Resend OTP
                  </button>
                )}
              </div>
            </form>
          )}
        </div>
      </div>

      {/* Footer note */}
      <div className="mt-8 flex items-center justify-center gap-2 text-center text-[11px] text-zinc-500">
        <ShieldCheck className="h-3.5 w-3.5 text-emerald-500" />
        <span>18+ Only • Play Responsibly • Provably Fair Rounds</span>
      </div>
    </div>
  );
}
