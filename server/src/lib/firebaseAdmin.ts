import {
  cert,
  getApp,
  getApps,
  initializeApp,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { config } from '../config.js';
import { AppError } from '../errors.js';

export function resolveFirebaseServiceAccount(): ServiceAccount | null {
  if (config.firebase.serviceAccountJson) {
    try {
      const parsed = JSON.parse(
        config.firebase.serviceAccountJson,
      ) as ServiceAccount & {
        project_id?: string;
        client_email?: string;
        private_key?: string;
      };
      return {
        projectId: parsed.projectId ?? parsed.project_id,
        clientEmail: parsed.clientEmail ?? parsed.client_email,
        privateKey: (parsed.privateKey ?? parsed.private_key ?? '').replace(
          /\\n/g,
          '\n',
        ),
      };
    } catch {
      throw new AppError(
        500,
        'INVALID_FIREBASE_CONFIG',
        'Invalid FIREBASE_SERVICE_ACCOUNT_JSON configuration.',
      );
    }
  }

  if (
    config.firebase.projectId &&
    config.firebase.clientEmail &&
    config.firebase.privateKey
  ) {
    return {
      projectId: config.firebase.projectId,
      clientEmail: config.firebase.clientEmail,
      privateKey: config.firebase.privateKey,
    };
  }

  return null;
}

function getFirebaseAuth() {
  if (getApps().length === 0) {
    const serviceAccount = resolveFirebaseServiceAccount();
    if (!serviceAccount) {
      throw new AppError(
        500,
        'FIREBASE_NOT_CONFIGURED',
        'Firebase authentication is not configured on the server.',
      );
    }
    initializeApp({
      credential: cert(serviceAccount),
    });
  }
  return getAuth(getApp());
}

export async function verifyFirebaseIdToken(
  idToken: string,
): Promise<DecodedIdToken> {
  const auth = getFirebaseAuth();
  try {
    return await auth.verifyIdToken(idToken, true);
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(
      401,
      'INVALID_FIREBASE_TOKEN',
      'Phone verification expired or invalid. Please try again.',
    );
  }
}
