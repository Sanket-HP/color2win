import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load server/.env first, then fallback to root .env
dotenv.config({ path: path.resolve(__dirname, '../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });

const rawOrigins = process.env.CLIENT_ORIGIN ?? 'http://localhost:5173';
const clientOrigins = rawOrigins
  .split(',')
  .map((origin) => origin.trim().replace(/\/+$/, ''))
  .filter(Boolean);

export const config = {
  port: Number(process.env.PORT || 4000),
  nodeEnv: process.env.NODE_ENV ?? 'development',
  clientOrigin: clientOrigins[0] ?? 'http://localhost:5173',
  clientOrigins:
    clientOrigins.length > 0 ? clientOrigins : ['http://localhost:5173'],
  databaseUrl:
    process.env.DATABASE_URL ??
    'postgresql://color2win:color2win_secret@localhost:5432/color2win',
  jwtSecret: process.env.JWT_SECRET ?? 'color2win-dev-secret-change-in-prod',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? '7d',
  welcomeBonus: Math.max(0, Number(process.env.WELCOME_BONUS ?? 0)),
  otpExpirySeconds: Math.max(60, Number(process.env.OTP_EXPIRY_SECONDS ?? 300)),
  exposeDevOtp:
    process.env.EXPOSE_DEV_OTP !== undefined
      ? process.env.EXPOSE_DEV_OTP === 'true'
      : (process.env.NODE_ENV ?? 'development') !== 'production',
};
