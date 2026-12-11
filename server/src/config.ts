import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env first, then fallback to root .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const CAPACITOR_ORIGINS = [
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
];

const rawOrigins =
  process.env.CLIENT_ORIGIN ??
  'http://localhost:5173,https://localhost,http://localhost,capacitor://localhost';
const parsedOrigins = rawOrigins
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

const clientOrigins = Array.from(
  new Set([...parsedOrigins, ...CAPACITOR_ORIGINS]),
);

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  clientOrigin: parsedOrigins[0] ?? 'http://localhost:5173',
  clientOrigins,
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://color2win:color2win_secret@localhost:5432/color2win',
  jwtSecret: process.env.JWT_SECRET ?? 'color2win-dev-secret-change-in-prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  welcomeBonus: Math.max(0, Number(process.env.WELCOME_BONUS ?? 0)),
  otpExpirySeconds: Math.max(60, Number(process.env.OTP_EXPIRY_SECONDS ?? 300)),
  firebase: {
    serviceAccountJson: (process.env.FIREBASE_SERVICE_ACCOUNT_JSON ?? '').trim(),
    projectId: (process.env.FIREBASE_PROJECT_ID ?? '').trim(),
    clientEmail: (process.env.FIREBASE_CLIENT_EMAIL ?? '').trim(),
    privateKey: (process.env.FIREBASE_PRIVATE_KEY ?? '')
      .trim()
      .replace(/\\n/g, '\n'),
  },
};
