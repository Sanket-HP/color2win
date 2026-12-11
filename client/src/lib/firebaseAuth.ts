import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, RecaptchaVerifier } from 'firebase/auth';

let recaptchaVerifierInstance: RecaptchaVerifier | null = null;
let activeListeners: PluginListenerHandle[] = [];

const PHONE_SEND_TIMEOUT_MS = 20_000;

async function clearActiveListeners(): Promise<void> {
  const handles = activeListeners;
  activeListeners = [];
  await Promise.all(handles.map((h) => h.remove().catch(() => undefined)));
}

function getWebFirebaseConfig() {
  const measurementId = import.meta.env.VITE_FIREBASE_MEASUREMENT_ID || '';
  return {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || '',
    ...(measurementId ? { measurementId } : {}),
  };
}

function ensureWebFirebaseInitialized(): void {
  if (Capacitor.isNativePlatform()) return;

  const cfg = getWebFirebaseConfig();
  if (!cfg.apiKey || !cfg.projectId || !cfg.appId) {
    throw new Error(
      'Firebase Web SDK is not configured. Set VITE_FIREBASE_* keys or run inside the Android app.',
    );
  }

  if (getApps().length === 0) {
    initializeApp(cfg);
  }
}

async function getFirebaseAuthPlugin() {
  ensureWebFirebaseInitialized();
  const { FirebaseAuthentication } = await import(
    '@capacitor-firebase/authentication'
  );
  return FirebaseAuthentication;
}

function getOrCreateRecaptchaVerifier(): RecaptchaVerifier {
  const app = getApp();
  const auth = getAuth(app);

  if (recaptchaVerifierInstance) {
    recaptchaVerifierInstance.clear();
    recaptchaVerifierInstance = null;
  }

  recaptchaVerifierInstance = new RecaptchaVerifier(
    auth,
    'recaptcha-container',
    {
      size: 'invisible',
    },
  );
  return recaptchaVerifierInstance;
}

export type SendPhoneOtpResult =
  | { status: 'code_sent'; verificationId: string }
  | { status: 'auto_verified'; idToken: string };

export async function sendPhoneOtp(
  tenDigitPhone: string,
  options?: {
    resend?: boolean;
    onAutoVerified?: (idToken: string) => void;
    onAutoVerifyError?: (message: string) => void;
  },
): Promise<SendPhoneOtpResult> {
  const cleanTenDigits = tenDigitPhone.replace(/\D/g, '').slice(-10);
  if (!/^[6-9]\d{9}$/.test(cleanTenDigits)) {
    throw new Error('Enter a valid 10-digit Indian mobile number.');
  }

  await clearActiveListeners();

  const FirebaseAuthentication = await getFirebaseAuthPlugin();
  const phoneNumber = `+91${cleanTenDigits}`;
  const recaptchaVerifier = Capacitor.isNativePlatform()
    ? undefined
    : getOrCreateRecaptchaVerifier();

  let capturedVerificationId = '';
  let settled = false;

  const verificationPromise = new Promise<SendPhoneOtpResult>(
    (resolve, reject) => {
      const start = async () => {
        try {
          // 1. Register all listeners BEFORE invoking signInWithPhoneNumber
          const sentHandle = await FirebaseAuthentication.addListener(
            'phoneCodeSent',
            (event) => {
              capturedVerificationId = event.verificationId;
              if (!settled) {
                settled = true;
                // Resolve immediately so the OTP screen opens in 1-2s;
                // keep phoneVerificationCompleted active in background.
                resolve({
                  status: 'code_sent',
                  verificationId: event.verificationId,
                });
              }
            },
          );
          activeListeners.push(sentHandle);

          const completedHandle = await FirebaseAuthentication.addListener(
            'phoneVerificationCompleted',
            async (event) => {
              try {
                if (
                  !event.user &&
                  event.verificationCode &&
                  capturedVerificationId
                ) {
                  await FirebaseAuthentication.confirmVerificationCode({
                    verificationId: capturedVerificationId,
                    verificationCode: event.verificationCode,
                  });
                }

                const { token } = await FirebaseAuthentication.getIdToken({
                  forceRefresh: true,
                });
                if (!token) {
                  throw new Error('Could not retrieve verification token.');
                }

                await clearActiveListeners();
                if (!settled) {
                  settled = true;
                  resolve({ status: 'auto_verified', idToken: token });
                } else {
                  options?.onAutoVerified?.(token);
                }
              } catch (err) {
                await clearActiveListeners();
                const message =
                  err instanceof Error
                    ? err.message
                    : 'Automatic phone verification failed.';
                if (!settled) {
                  settled = true;
                  reject(new Error(message));
                } else {
                  options?.onAutoVerifyError?.(message);
                }
              }
            },
          );
          activeListeners.push(completedHandle);

          const failedHandle = await FirebaseAuthentication.addListener(
            'phoneVerificationFailed',
            async (event) => {
              await clearActiveListeners();
              const message =
                event.message || 'Failed to send SMS OTP. Please try again.';
              if (!settled) {
                settled = true;
                reject(new Error(message));
              } else {
                options?.onAutoVerifyError?.(message);
              }
            },
          );
          activeListeners.push(failedHandle);

          // 2. Fire signInWithPhoneNumber without blocking on auto-retrieval timeout
          void FirebaseAuthentication.signInWithPhoneNumber({
            phoneNumber,
            timeout: 30,
            ...(recaptchaVerifier ? { recaptchaVerifier } : {}),
            ...(options?.resend ? { resendCode: true } : {}),
          }).catch(async (err) => {
            if (!settled) {
              settled = true;
              await clearActiveListeners();
              reject(
                err instanceof Error
                  ? err
                  : new Error('Failed to start phone verification.'),
              );
            }
          });
        } catch (err) {
          if (!settled) {
            settled = true;
            await clearActiveListeners();
            reject(
              err instanceof Error
                ? err
                : new Error('Failed to start phone verification.'),
            );
          }
        }
      };

      void start();
    },
  );

  let timeoutId: number | undefined;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = window.setTimeout(() => {
      if (!settled) {
        settled = true;
        void clearActiveListeners();
        reject(
          new Error(
            'Verification timed out. Check internet connection and try again.',
          ),
        );
      }
    }, PHONE_SEND_TIMEOUT_MS);
  });

  try {
    return await Promise.race([verificationPromise, timeoutPromise]);
  } finally {
    if (timeoutId !== undefined) {
      window.clearTimeout(timeoutId);
    }
  }
}

export async function confirmPhoneOtp(
  verificationId: string,
  smsCode: string,
): Promise<string> {
  if (!verificationId) {
    throw new Error('Verification session missing. Please request a new OTP.');
  }
  const cleanCode = smsCode.trim();
  if (!/^\d{6}$/.test(cleanCode)) {
    throw new Error('Enter the 6-digit SMS code.');
  }

  await clearActiveListeners();
  const FirebaseAuthentication = await getFirebaseAuthPlugin();
  await FirebaseAuthentication.confirmVerificationCode({
    verificationId,
    verificationCode: cleanCode,
  });

  const { token } = await FirebaseAuthentication.getIdToken({
    forceRefresh: true,
  });

  if (!token) {
    throw new Error('Failed to obtain Firebase ID token.');
  }
  return token;
}

export async function signOutFirebase(): Promise<void> {
  try {
    await clearActiveListeners();
    if (!Capacitor.isNativePlatform()) {
      const cfg = getWebFirebaseConfig();
      if (!cfg.apiKey) return;
    }
    const FirebaseAuthentication = await getFirebaseAuthPlugin();
    await FirebaseAuthentication.signOut();
  } catch {
    // Ignore signOut cleanup errors
  }
}
