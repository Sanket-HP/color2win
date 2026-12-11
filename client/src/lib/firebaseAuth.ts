import { Capacitor, type PluginListenerHandle } from '@capacitor/core';
import { getApp, getApps, initializeApp } from 'firebase/app';
import { getAuth, RecaptchaVerifier } from 'firebase/auth';

let recaptchaVerifierInstance: RecaptchaVerifier | null = null;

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

  const FirebaseAuthentication = await getFirebaseAuthPlugin();
  const phoneNumber = `+91${cleanTenDigits}`;
  const recaptchaVerifier = Capacitor.isNativePlatform()
    ? undefined
    : getOrCreateRecaptchaVerifier();

  let capturedVerificationId = '';
  let settled = false;
  const handles: PluginListenerHandle[] = [];

  const cleanup = async () => {
    await Promise.all(handles.map((h) => h.remove().catch(() => undefined)));
  };

  return new Promise<SendPhoneOtpResult>((resolve, reject) => {
    const setupAndSend = async () => {
      try {
        const sentHandle = await FirebaseAuthentication.addListener(
          'phoneCodeSent',
          (event) => {
            capturedVerificationId = event.verificationId;
            if (!settled) {
              settled = true;
              resolve({
                status: 'code_sent',
                verificationId: event.verificationId,
              });
            }
          },
        );
        handles.push(sentHandle);

        const completedHandle = await FirebaseAuthentication.addListener(
          'phoneVerificationCompleted',
          async (event) => {
            try {
              if (!event.user && event.verificationCode && capturedVerificationId) {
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

              await cleanup();
              if (!settled) {
                settled = true;
                resolve({ status: 'auto_verified', idToken: token });
              } else {
                options?.onAutoVerified?.(token);
              }
            } catch (err) {
              await cleanup();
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
        handles.push(completedHandle);

        const failedHandle = await FirebaseAuthentication.addListener(
          'phoneVerificationFailed',
          async (event) => {
            await cleanup();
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
        handles.push(failedHandle);

        await FirebaseAuthentication.signInWithPhoneNumber({
          phoneNumber,
          ...(recaptchaVerifier ? { recaptchaVerifier } : {}),
          ...(options?.resend ? { resendCode: true } : {}),
        });
      } catch (err) {
        await cleanup();
        if (!settled) {
          settled = true;
          reject(
            err instanceof Error
              ? err
              : new Error('Failed to start phone verification.'),
          );
        }
      }
    };

    void setupAndSend();
  });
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
