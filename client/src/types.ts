export type ColorChoice = 'GREEN' | 'RED' | 'VIOLET';
export type RankTier = 'BRONZE' | 'SILVER' | 'GOLD';
export type RoundStatus = 'OPEN' | 'LOCKED' | 'SETTLED';
export type BetStatus = 'PENDING' | 'WON' | 'LOST';
export type WalletTxType =
  | 'DEPOSIT'
  | 'BET_PLACED'
  | 'ROUND_WIN'
  | 'WITHDRAWAL'
  | 'WELCOME_BONUS';

export type WalletTxDirection = 'CREDIT' | 'DEBIT';
export type WalletTxStatus = 'COMPLETED' | 'PENDING' | 'FAILED';

export type AppScreen = 'home' | 'wallet' | 'settings';

export interface UserProfile {
  id: string;
  mobileNumber: string;
  displayName: string;
  rankTier: RankTier;
  winStreak: number;
  balance: number;
  withdrawableBalance: number;
  totalWon: number;
  soundEnabled: boolean;
  animationsEnabled: boolean;
  createdAt: string;
}

export interface PublicRound {
  id: string;
  roundCode: string;
  status: RoundStatus;
  serverSeedHash: string;
  startsAt: string;
  locksAt: string;
  endsAt: string;
  remainingSeconds: number;
  isLocked: boolean;
  winningNumber: number | null;
  winningColor: ColorChoice | null;
  serverSeed: string | null;
  hmacDigest: string | null;
  settledAt: string | null;
}

export interface BetRecord {
  id: string;
  roundId: string;
  roundCode?: string;
  userId: string;
  color: ColorChoice;
  amount: number;
  rankTierAtBet: RankTier;
  multiplier: number;
  potentialPayout: number;
  actualPayout: number;
  status: BetStatus;
  createdAt: string;
  settledAt: string | null;
}

export interface LeaderboardEntry {
  rankPosition: number;
  userId: string;
  displayName: string;
  maskedMobile: string;
  rankTier: RankTier;
  winStreak: number;
  totalWon: number;
}

export interface WalletTransactionRecord {
  id: string;
  type: WalletTxType;
  amount: number;
  direction: WalletTxDirection;
  balanceBefore: number;
  balanceAfter: number;
  status: WalletTxStatus;
  referenceId: string | null;
  upiId: string | null;
  description: string;
  metadata: Record<string, unknown>;
  createdAt: string;
}

export interface RoundSettlementBanner {
  roundId: string;
  roundCode: string;
  winningColor: ColorChoice;
  winningNumber: number;
  totalPayout: number;
  wonRound: boolean;
  newRankTier: RankTier;
  winStreak: number;
}
