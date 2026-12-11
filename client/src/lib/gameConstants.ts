import type { ColorChoice, RankTier } from '../types';

export const MIN_BET_AMOUNT = 10;
export const MAX_BET_AMOUNT = 1000;
export const QUICK_BET_CHIPS = [10, 50, 100, 500, 1000] as const;
export const QUICK_DEPOSIT_AMOUNTS = [100, 250, 500, 1000] as const;

export const RANK_MULTIPLIERS: Record<RankTier, Record<ColorChoice, number>> = {
  BRONZE: { GREEN: 1.8, RED: 1.8, VIOLET: 4.5 },
  SILVER: { GREEN: 1.95, RED: 1.95, VIOLET: 4.5 },
  GOLD: { GREEN: 2.1, RED: 2.1, VIOLET: 4.5 },
};

export function getActiveMultiplier(rank: RankTier, color: ColorChoice): number {
  return RANK_MULTIPLIERS[rank][color];
}

export function formatINR(amount: number): string {
  return `₹${amount.toLocaleString('en-IN', {
    minimumFractionDigits: amount % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export function formatMobileDisplay(mobile: string): string {
  const digits = mobile.replace(/\D/g, '').slice(-10);
  if (digits.length !== 10) return mobile;
  return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
}

export function getNextRankProgress(winStreak: number): {
  currentRank: RankTier;
  nextRank: RankTier | null;
  winsNeeded: number;
  progressPercent: number;
  label: string;
} {
  if (winStreak >= 5) {
    return {
      currentRank: 'GOLD',
      nextRank: null,
      winsNeeded: 0,
      progressPercent: 100,
      label: 'Max Rank Tier Unlocked (2.1x)',
    };
  }
  if (winStreak >= 3) {
    const needed = 5 - winStreak;
    return {
      currentRank: 'SILVER',
      nextRank: 'GOLD',
      winsNeeded: needed,
      progressPercent: Math.round(((winStreak - 3) / 2) * 100),
      label: `${needed} consecutive ${needed === 1 ? 'win' : 'wins'} to Gold (2.1x)`,
    };
  }
  const needed = 3 - winStreak;
  return {
    currentRank: 'BRONZE',
    nextRank: 'SILVER',
    winsNeeded: needed,
    progressPercent: Math.round((winStreak / 3) * 100),
    label: `${needed} consecutive ${needed === 1 ? 'win' : 'wins'} to Silver (1.95x)`,
  };
}

export const COLOR_UI: Record<
  ColorChoice,
  {
    label: string;
    dotClass: string;
    pillClass: string;
    buttonClass: string;
    glowClass: string;
    numbersLabel: string;
  }
> = {
  GREEN: {
    label: 'Green',
    dotClass: 'bg-emerald-400 shadow-[0_0_10px_#10b981]',
    pillClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/40',
    buttonClass:
      'bg-gradient-to-br from-emerald-500 to-emerald-600 hover:from-emerald-400 hover:to-emerald-500 text-zinc-950 border-emerald-400/60',
    glowClass: 'shadow-[0_0_24px_-4px_rgba(16,185,129,0.55)]',
    numbersLabel: 'Odd (1, 3, 7, 9)',
  },
  VIOLET: {
    label: 'Violet',
    dotClass: 'bg-fuchsia-400 shadow-[0_0_10px_#d946ef]',
    pillClass: 'bg-fuchsia-500/15 text-fuchsia-300 border-fuchsia-500/40',
    buttonClass:
      'bg-gradient-to-br from-purple-500 to-fuchsia-600 hover:from-purple-400 hover:to-fuchsia-500 text-white border-fuchsia-400/60',
    glowClass: 'shadow-[0_0_24px_-4px_rgba(192,38,211,0.55)]',
    numbersLabel: 'Special (0, 5)',
  },
  RED: {
    label: 'Red',
    dotClass: 'bg-rose-500 shadow-[0_0_10px_#f43f5e]',
    pillClass: 'bg-rose-500/15 text-rose-300 border-rose-500/40',
    buttonClass:
      'bg-gradient-to-br from-rose-500 to-red-600 hover:from-rose-400 hover:to-red-500 text-white border-rose-400/60',
    glowClass: 'shadow-[0_0_24px_-4px_rgba(244,63,94,0.55)]',
    numbersLabel: 'Even (2, 4, 6, 8)',
  },
};
