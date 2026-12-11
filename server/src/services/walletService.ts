import crypto from 'node:crypto';
import {
  mapUserRow,
  mapWalletTxRow,
  type DbUserRow,
  type DbWalletTxRow,
} from '../db/mappers.js';
import { pool, withTransaction } from '../db/pool.js';
import {
  MAX_DEPOSIT_AMOUNT,
  MIN_DEPOSIT_AMOUNT,
  MIN_WITHDRAWAL_AMOUNT,
  roundCurrency,
} from '../domain/gameRules.js';
import { AppError } from '../errors.js';
import type { UserProfile, WalletTransactionRecord } from '../types.js';

const UPI_REGEX = /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/;

export async function depositToWallet(
  userId: string,
  rawAmount: number,
  paymentChannel = 'UPI_INSTANT',
): Promise<{ user: UserProfile; transaction: WalletTransactionRecord }> {
  const amount = roundCurrency(Number(rawAmount));
  if (
    !Number.isFinite(amount) ||
    amount < MIN_DEPOSIT_AMOUNT ||
    amount > MAX_DEPOSIT_AMOUNT
  ) {
    throw new AppError(
      400,
      'INVALID_DEPOSIT_AMOUNT',
      `Deposit amount must be between ₹${MIN_DEPOSIT_AMOUNT} and ₹${MAX_DEPOSIT_AMOUNT.toLocaleString('en-IN')}.`,
    );
  }

  return withTransaction(async (client) => {
    const userRes = await client.query<DbUserRow>(
      'SELECT * FROM users WHERE id = $1 FOR UPDATE',
      [userId],
    );
    if (!userRes.rowCount || userRes.rowCount === 0) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User account not found.');
    }

    const userRow = userRes.rows[0];
    const balanceBefore = Number(userRow.balance);
    const balanceAfter = roundCurrency(balanceBefore + amount);

    const updatedRes = await client.query<DbUserRow>(
      `UPDATE users
       SET balance = $2, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [userId, balanceAfter],
    );

    const refId = `UPI${Date.now().toString().slice(-8)}${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const txRes = await client.query<DbWalletTxRow>(
      `INSERT INTO wallet_transactions
         (user_id, type, amount, direction, balance_before, balance_after, status, reference_id, description, metadata)
       VALUES
         ($1, 'DEPOSIT', $2, 'CREDIT', $3, $4, 'COMPLETED', $5, $6, $7)
       RETURNING *`,
      [
        userId,
        amount,
        balanceBefore,
        balanceAfter,
        refId,
        `Deposit via ${paymentChannel}`,
        JSON.stringify({ paymentChannel, simulatedGateway: true }),
      ],
    );

    return {
      user: mapUserRow(updatedRes.rows[0]),
      transaction: mapWalletTxRow(txRes.rows[0]),
    };
  });
}

export async function withdrawFromWallet(
  userId: string,
  rawAmount: number,
  rawUpiId: string,
): Promise<{ user: UserProfile; transaction: WalletTransactionRecord }> {
  const amount = roundCurrency(Number(rawAmount));
  const upiId = rawUpiId.trim().toLowerCase();

  if (!UPI_REGEX.test(upiId)) {
    throw new AppError(
      400,
      'INVALID_UPI_ID',
      'Enter a valid UPI ID (e.g., player@upi or name@okaxis).',
    );
  }

  if (!Number.isFinite(amount) || amount < MIN_WITHDRAWAL_AMOUNT) {
    throw new AppError(
      400,
      'INVALID_WITHDRAWAL_AMOUNT',
      `Minimum withdrawal amount is ₹${MIN_WITHDRAWAL_AMOUNT}.`,
    );
  }

  return withTransaction(async (client) => {
    const userRes = await client.query<DbUserRow>(
      'SELECT * FROM users WHERE id = $1 FOR UPDATE',
      [userId],
    );
    if (!userRes.rowCount || userRes.rowCount === 0) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User account not found.');
    }

    const userRow = userRes.rows[0];
    const balanceBefore = Number(userRow.balance);
    const withdrawableBefore = Number(userRow.withdrawable_balance);

    if (amount > balanceBefore) {
      throw new AppError(
        400,
        'INSUFFICIENT_BALANCE',
        `Insufficient available balance. Available: ₹${balanceBefore.toFixed(2)}.`,
      );
    }

    const balanceAfter = roundCurrency(balanceBefore - amount);
    const withdrawableAfter = roundCurrency(
      Math.max(0, Math.min(balanceAfter, withdrawableBefore - amount)),
    );

    const updatedRes = await client.query<DbUserRow>(
      `UPDATE users
       SET balance = $2, withdrawable_balance = $3, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [userId, balanceAfter, withdrawableAfter],
    );

    const refId = `WDR${Date.now().toString().slice(-8)}${crypto
      .randomBytes(2)
      .toString('hex')
      .toUpperCase()}`;

    const txRes = await client.query<DbWalletTxRow>(
      `INSERT INTO wallet_transactions
         (user_id, type, amount, direction, balance_before, balance_after, status, reference_id, upi_id, description, metadata)
       VALUES
         ($1, 'WITHDRAWAL', $2, 'DEBIT', $3, $4, 'PENDING', $5, $6, $7, $8)
       RETURNING *`,
      [
        userId,
        amount,
        balanceBefore,
        balanceAfter,
        refId,
        upiId,
        `Withdrawal to ${upiId}`,
        JSON.stringify({ upiId, payoutRail: 'UPI' }),
      ],
    );

    return {
      user: mapUserRow(updatedRes.rows[0]),
      transaction: mapWalletTxRow(txRes.rows[0]),
    };
  });
}

export async function getWalletTransactions(
  userId: string,
  limit = 50,
  offset = 0,
): Promise<WalletTransactionRecord[]> {
  const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
  const safeOffset = Math.max(0, Math.floor(offset));

  const res = await pool.query<DbWalletTxRow>(
    `SELECT *
     FROM wallet_transactions
     WHERE user_id = $1
     ORDER BY created_at DESC
     LIMIT $2 OFFSET $3`,
    [userId, safeLimit, safeOffset],
  );

  return res.rows.map(mapWalletTxRow);
}
