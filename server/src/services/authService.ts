import crypto from 'node:crypto';
import { config } from '../config.js';
import { mapUserRow, type DbUserRow } from '../db/mappers.js';
import { pool, withTransaction } from '../db/pool.js';
import { AppError } from '../errors.js';
import { signAuthToken } from '../middleware/auth.js';
import type { UserProfile } from '../types.js';

const RESEND_COOLDOWN_SECONDS = 30;
const MAX_OTP_ATTEMPTS = 5;

export function normalizeIndianMobile(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  let tenDigits = digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    tenDigits = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    tenDigits = digits.slice(1);
  }

  if (!/^[6-9]\d{9}$/.test(tenDigits)) {
    throw new AppError(
      400,
      'INVALID_MOBILE',
      'Enter a valid 10-digit Indian mobile number starting with 6-9.',
    );
  }
  return `+91${tenDigits}`;
}

function hashOtp(mobileNumber: string, code: string): string {
  return crypto
    .createHmac('sha256', config.jwtSecret)
    .update(`${mobileNumber}:${code}`)
    .digest('hex');
}

export async function sendOtp(rawMobile: string): Promise<{
  mobileNumber: string;
  expiresInSeconds: number;
  resendCooldownSeconds: number;
  devOtp?: string;
}> {
  const mobileNumber = normalizeIndianMobile(rawMobile);

  // Enforce resend cooldown
  const recent = await pool.query<{ created_at: Date }>(
    `SELECT created_at
     FROM otp_codes
     WHERE mobile_number = $1
     ORDER BY created_at DESC
     LIMIT 1`,
    [mobileNumber],
  );

  if (recent.rowCount && recent.rowCount > 0) {
    const elapsedSec =
      (Date.now() - new Date(recent.rows[0].created_at).getTime()) / 1000;
    if (elapsedSec < RESEND_COOLDOWN_SECONDS) {
      const wait = Math.ceil(RESEND_COOLDOWN_SECONDS - elapsedSec);
      throw new AppError(
        429,
        'OTP_COOLDOWN',
        `Please wait ${wait}s before requesting another OTP.`,
      );
    }
  }

  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = hashOtp(mobileNumber, code);
  const expiresAt = new Date(Date.now() + config.otpExpirySeconds * 1000);

  await pool.query(
    `INSERT INTO otp_codes (mobile_number, code_hash, expires_at)
     VALUES ($1, $2, $3)`,
    [mobileNumber, codeHash, expiresAt],
  );

  // Local development console OTP logger
  console.log(
    `\n========================================\n[Color2Win OTP] Mobile: ${mobileNumber} | Code: ${code} (expires in ${config.otpExpirySeconds}s)\n========================================\n`,
  );

  return {
    mobileNumber,
    expiresInSeconds: config.otpExpirySeconds,
    resendCooldownSeconds: RESEND_COOLDOWN_SECONDS,
    ...(config.exposeDevOtp ? { devOtp: code } : {}),
  };
}

export async function verifyOtpAndAuthenticate(
  rawMobile: string,
  rawCode: string,
): Promise<{
  token: string;
  user: UserProfile;
  isNewUser: boolean;
}> {
  const mobileNumber = normalizeIndianMobile(rawMobile);
  const code = rawCode.trim();
  if (!/^\d{6}$/.test(code)) {
    throw new AppError(400, 'INVALID_OTP_FORMAT', 'OTP must be 6 digits.');
  }

  return withTransaction(async (client) => {
    const otpRes = await client.query<{
      id: string;
      code_hash: string;
      attempts: number;
      consumed: boolean;
      expires_at: Date;
    }>(
      `SELECT id, code_hash, attempts, consumed, expires_at
       FROM otp_codes
       WHERE mobile_number = $1
       ORDER BY created_at DESC
       LIMIT 1
       FOR UPDATE`,
      [mobileNumber],
    );

    if (!otpRes.rowCount || otpRes.rowCount === 0) {
      throw new AppError(
        400,
        'OTP_NOT_FOUND',
        'No active OTP found. Please request a new OTP.',
      );
    }

    const otpRow = otpRes.rows[0];
    if (otpRow.consumed) {
      throw new AppError(
        400,
        'OTP_USED',
        'This OTP has already been used. Please request a new one.',
      );
    }

    if (new Date(otpRow.expires_at).getTime() < Date.now()) {
      throw new AppError(
        400,
        'OTP_EXPIRED',
        'OTP has expired. Please request a new one.',
      );
    }

    if (otpRow.attempts >= MAX_OTP_ATTEMPTS) {
      throw new AppError(
        429,
        'OTP_LOCKED',
        'Too many invalid attempts. Please request a new OTP.',
      );
    }

    const expectedHash = hashOtp(mobileNumber, code);
    const matches = crypto.timingSafeEqual(
      Buffer.from(otpRow.code_hash, 'hex'),
      Buffer.from(expectedHash, 'hex'),
    );

    if (!matches) {
      await client.query(
        'UPDATE otp_codes SET attempts = attempts + 1 WHERE id = $1',
        [otpRow.id],
      );
      throw new AppError(401, 'INVALID_OTP', 'Incorrect OTP. Please try again.');
    }

    await client.query('UPDATE otp_codes SET consumed = TRUE WHERE id = $1', [
      otpRow.id,
    ]);

    // Check existing user or create account automatically
    const existingUser = await client.query<DbUserRow>(
      'SELECT * FROM users WHERE mobile_number = $1 FOR UPDATE',
      [mobileNumber],
    );

    let userRow: DbUserRow;
    let isNewUser = false;

    if (existingUser.rowCount && existingUser.rowCount > 0) {
      userRow = existingUser.rows[0];
    } else {
      isNewUser = true;
      const last4 = mobileNumber.slice(-4);
      const displayName = `Player${last4}`;
      const welcomeBonus = config.welcomeBonus;

      const inserted = await client.query<DbUserRow>(
        `INSERT INTO users (mobile_number, display_name, rank_tier, balance, withdrawable_balance)
         VALUES ($1, $2, 'BRONZE', $3, 0.00)
         RETURNING *`,
        [mobileNumber, displayName, welcomeBonus],
      );
      userRow = inserted.rows[0];

      if (welcomeBonus > 0) {
        await client.query(
          `INSERT INTO wallet_transactions
             (user_id, type, amount, direction, balance_before, balance_after, status, description, metadata)
           VALUES
             ($1, 'WELCOME_BONUS', $2, 'CREDIT', 0.00, $2, 'COMPLETED', 'Welcome joining bonus', '{"source":"signup"}'::jsonb)`,
          [userRow.id, welcomeBonus],
        );
      }
    }

    const user = mapUserRow(userRow);
    const token = signAuthToken({
      sub: user.id,
      mobileNumber: user.mobileNumber,
    });

    return { token, user, isNewUser };
  });
}

export async function getUserProfile(userId: string): Promise<UserProfile> {
  const result = await pool.query<DbUserRow>(
    'SELECT * FROM users WHERE id = $1',
    [userId],
  );
  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User account not found.');
  }
  return mapUserRow(result.rows[0]);
}

export async function updateUserPreferences(
  userId: string,
  prefs: { soundEnabled?: boolean; animationsEnabled?: boolean },
): Promise<UserProfile> {
  const result = await pool.query<DbUserRow>(
    `UPDATE users
     SET
       sound_enabled = COALESCE($2, sound_enabled),
       animations_enabled = COALESCE($3, animations_enabled),
       updated_at = NOW()
     WHERE id = $1
     RETURNING *`,
    [
      userId,
      prefs.soundEnabled ?? null,
      prefs.animationsEnabled ?? null,
    ],
  );
  if (!result.rowCount || result.rowCount === 0) {
    throw new AppError(404, 'USER_NOT_FOUND', 'User account not found.');
  }
  return mapUserRow(result.rows[0]);
}
