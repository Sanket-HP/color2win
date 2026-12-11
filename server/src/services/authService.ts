import type pg from 'pg';
import { config } from '../config.js';
import { mapUserRow, type DbUserRow } from '../db/mappers.js';
import { pool, withTransaction } from '../db/pool.js';
import { AppError } from '../errors.js';
import { verifyFirebaseIdToken } from '../lib/firebaseAdmin.js';
import { signAuthToken } from '../middleware/auth.js';
import type { UserProfile } from '../types.js';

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

async function findOrCreateUserAndIssueJwt(
  client: pg.PoolClient,
  mobileNumber: string,
): Promise<{
  token: string;
  user: UserProfile;
  isNewUser: boolean;
}> {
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
}

export async function authenticateWithFirebaseIdToken(idToken: string): Promise<{
  token: string;
  user: UserProfile;
  isNewUser: boolean;
}> {
  const decoded = await verifyFirebaseIdToken(idToken);
  if (!decoded.phone_number) {
    throw new AppError(
      400,
      'PHONE_NUMBER_MISSING',
      'Verified Firebase account does not contain a phone number.',
    );
  }

  const mobileNumber = normalizeIndianMobile(decoded.phone_number);

  return withTransaction((client) =>
    findOrCreateUserAndIssueJwt(client, mobileNumber),
  );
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
