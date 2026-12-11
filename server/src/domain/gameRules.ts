import crypto from 'node:crypto';
import type { ColorChoice, RankTier } from '../types.js';

export const ROUND_DURATION_SECONDS = 60;
export const LOCKOUT_SECONDS = 15;
export const BETTING_WINDOW_SECONDS = ROUND_DURATION_SECONDS - LOCKOUT_SECONDS; // 45s

export const MIN_BET_AMOUNT = 10;
export const MAX_BET_AMOUNT = 1000;
export const MIN_DEPOSIT_AMOUNT = 10;
export const MAX_DEPOSIT_AMOUNT = 100000;
export const MIN_WITHDRAWAL_AMOUNT = 10;

export const RANK_MULTIPLIERS: Record<RankTier, Record<ColorChoice, number>> = {
  BRONZE: { GREEN: 1.8, RED: 1.8, VIOLET: 4.5 },
  SILVER: { GREEN: 1.95, RED: 1.95, VIOLET: 4.5 },
  GOLD: { GREEN: 2.1, RED: 2.1, VIOLET: 4.5 },
};

/**
 * Computes the player's rank tier from their current consecutive win streak:
 * - BRONZE: 0-2 streak
 * - SILVER: 3-4 streak
 * - GOLD:   5+ streak
 */
export function calculateRankTier(winStreak: number): RankTier {
  if (winStreak >= 5) return 'GOLD';
  if (winStreak >= 3) return 'SILVER';
  return 'BRONZE';
}

export function getMultiplier(rankTier: RankTier, color: ColorChoice): number {
  return RANK_MULTIPLIERS[rankTier][color];
}

export function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

export function generateServerSeed(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function hashServerSeed(serverSeed: string): string {
  return crypto.createHash('sha256').update(serverSeed).digest('hex');
}

/**
 * Deterministically derives the winning digit (0-9) and color from
 * HMAC-SHA256(key = serverSeed, message = roundCode):
 * - VIOLET on 0 or 5
 * - RED on even (2, 4, 6, 8)
 * - GREEN on odd (1, 3, 7, 9)
 */
export function computeRoundOutcome(
  serverSeed: string,
  roundCode: string,
): {
  hmacDigest: string;
  winningNumber: number;
  winningColor: ColorChoice;
} {
  const hmacDigest = crypto
    .createHmac('sha256', serverSeed)
    .update(roundCode)
    .digest('hex');

  const sample = parseInt(hmacDigest.slice(0, 8), 16);
  const winningNumber = sample % 10;

  let winningColor: ColorChoice;
  if (winningNumber === 0 || winningNumber === 5) {
    winningColor = 'VIOLET';
  } else if (winningNumber % 2 === 0) {
    winningColor = 'RED';
  } else {
    winningColor = 'GREEN';
  }

  return {
    hmacDigest,
    winningNumber,
    winningColor,
  };
}

export function maskMobileNumber(mobile: string): string {
  const digits = mobile.replace(/\D/g, '').slice(-10);
  if (digits.length < 10) return mobile;
  return `+91 ${digits.slice(0, 2)}••••${digits.slice(-4)}`;
}
