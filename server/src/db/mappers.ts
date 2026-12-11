import { maskMobileNumber } from '../domain/gameRules.js';
import type {
  BetRecord,
  ColorChoice,
  LeaderboardEntry,
  PublicRound,
  RankTier,
  RoundStatus,
  UserProfile,
  WalletTransactionRecord,
} from '../types.js';

export interface DbUserRow {
  id: string;
  mobile_number: string;
  display_name: string;
  rank_tier: RankTier;
  win_streak: number;
  balance: string;
  withdrawable_balance: string;
  total_won: string;
  sound_enabled: boolean;
  animations_enabled: boolean;
  created_at: Date | string;
}

export interface DbRoundRow {
  id: string;
  round_number: string | number;
  round_code: string;
  status: RoundStatus;
  server_seed: string;
  server_seed_hash: string;
  hmac_digest: string | null;
  winning_number: number | null;
  winning_color: ColorChoice | null;
  starts_at: Date | string;
  locks_at: Date | string;
  ends_at: Date | string;
  settled_at: Date | string | null;
}

export interface DbBetRow {
  id: string;
  round_id: string;
  round_code?: string;
  user_id: string;
  color: ColorChoice;
  amount: string;
  rank_tier_at_bet: RankTier;
  multiplier: string;
  potential_payout: string;
  actual_payout: string;
  status: 'PENDING' | 'WON' | 'LOST';
  created_at: Date | string;
  settled_at: Date | string | null;
}

export interface DbWalletTxRow {
  id: string;
  user_id: string;
  type: WalletTransactionRecord['type'];
  amount: string;
  direction: WalletTransactionRecord['direction'];
  balance_before: string;
  balance_after: string;
  status: WalletTransactionRecord['status'];
  reference_id: string | null;
  upi_id: string | null;
  description: string;
  metadata: Record<string, unknown>;
  created_at: Date | string;
}

export function mapUserRow(row: DbUserRow): UserProfile {
  return {
    id: row.id,
    mobileNumber: row.mobile_number,
    displayName: row.display_name,
    rankTier: row.rank_tier,
    winStreak: Number(row.win_streak),
    balance: Number(row.balance),
    withdrawableBalance: Number(row.withdrawable_balance),
    totalWon: Number(row.total_won),
    soundEnabled: Boolean(row.sound_enabled),
    animationsEnabled: Boolean(row.animations_enabled),
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function mapRoundRow(row: DbRoundRow, nowMs = Date.now()): PublicRound {
  const endsAtMs = new Date(row.ends_at).getTime();
  const locksAtMs = new Date(row.locks_at).getTime();
  const remainingSeconds = Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000));
  const isSettled = row.status === 'SETTLED';
  const isLocked = row.status !== 'OPEN' || nowMs >= locksAtMs;

  return {
    id: row.id,
    roundCode: row.round_code,
    status: row.status,
    serverSeedHash: row.server_seed_hash,
    startsAt: new Date(row.starts_at).toISOString(),
    locksAt: new Date(row.locks_at).toISOString(),
    endsAt: new Date(row.ends_at).toISOString(),
    remainingSeconds: isSettled ? 0 : remainingSeconds,
    isLocked,
    winningNumber: row.winning_number,
    winningColor: row.winning_color,
    // Never reveal serverSeed or hmacDigest until round is settled
    serverSeed: isSettled ? row.server_seed : null,
    hmacDigest: isSettled ? row.hmac_digest : null,
    settledAt: row.settled_at ? new Date(row.settled_at).toISOString() : null,
  };
}

export function mapBetRow(row: DbBetRow): BetRecord {
  return {
    id: row.id,
    roundId: row.round_id,
    roundCode: row.round_code,
    userId: row.user_id,
    color: row.color,
    amount: Number(row.amount),
    rankTierAtBet: row.rank_tier_at_bet,
    multiplier: Number(row.multiplier),
    potentialPayout: Number(row.potential_payout),
    actualPayout: Number(row.actual_payout),
    status: row.status,
    createdAt: new Date(row.created_at).toISOString(),
    settledAt: row.settled_at ? new Date(row.settled_at).toISOString() : null,
  };
}

export function mapWalletTxRow(row: DbWalletTxRow): WalletTransactionRecord {
  return {
    id: row.id,
    type: row.type,
    amount: Number(row.amount),
    direction: row.direction,
    balanceBefore: Number(row.balance_before),
    balanceAfter: Number(row.balance_after),
    status: row.status,
    referenceId: row.reference_id,
    upiId: row.upi_id,
    description: row.description,
    metadata: row.metadata ?? {},
    createdAt: new Date(row.created_at).toISOString(),
  };
}

export function mapLeaderboardRow(
  row: DbUserRow,
  index: number,
): LeaderboardEntry {
  return {
    rankPosition: index + 1,
    userId: row.id,
    displayName: row.display_name,
    maskedMobile: maskMobileNumber(row.mobile_number),
    rankTier: row.rank_tier,
    winStreak: Number(row.win_streak),
    totalWon: Number(row.total_won),
  };
}
