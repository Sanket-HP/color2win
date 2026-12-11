import { Award, Crown, Shield } from 'lucide-react';
import type { RankTier } from '../types';

const RANK_STYLES: Record<
  RankTier,
  {
    label: string;
    classes: string;
    Icon: typeof Shield;
  }
> = {
  BRONZE: {
    label: 'Bronze',
    classes:
      'bg-amber-950/70 text-amber-300 border-amber-700/60 shadow-[0_0_12px_-4px_rgba(217,119,6,0.5)]',
    Icon: Shield,
  },
  SILVER: {
    label: 'Silver',
    classes:
      'bg-slate-800/80 text-slate-200 border-slate-500/60 shadow-[0_0_12px_-4px_rgba(148,163,184,0.5)]',
    Icon: Award,
  },
  GOLD: {
    label: 'Gold',
    classes:
      'bg-yellow-950/75 text-yellow-300 border-yellow-500/70 shadow-[0_0_14px_-3px_rgba(234,179,8,0.65)]',
    Icon: Crown,
  },
};

export function RankBadge({
  rank,
  compact = false,
}: {
  rank: RankTier;
  compact?: boolean;
}) {
  const cfg = RANK_STYLES[rank];
  const Icon = cfg.Icon;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border font-semibold tracking-wide uppercase ${
        compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
      } ${cfg.classes}`}
    >
      <Icon className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      {cfg.label}
    </span>
  );
}
