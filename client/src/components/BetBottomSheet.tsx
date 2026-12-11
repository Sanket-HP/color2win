import { AlertCircle, ArrowUpRight, Sparkles, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  COLOR_UI,
  formatINR,
  getActiveMultiplier,
  MAX_BET_AMOUNT,
  MIN_BET_AMOUNT,
  QUICK_BET_CHIPS,
} from '../lib/gameConstants';
import { soundFx } from '../lib/sound';
import type { ColorChoice, PublicRound, UserProfile } from '../types';
import { RankBadge } from './RankBadge';

export function BetBottomSheet({
  color,
  round,
  user,
  onClose,
  onConfirm,
  onGoToWallet,
}: {
  color: ColorChoice | null;
  round: PublicRound | null;
  user: UserProfile;
  onClose: () => void;
  onConfirm: (amount: number) => Promise<void>;
  onGoToWallet: () => void;
}) {
  const [amountInput, setAmountInput] = useState<string>('100');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (color) {
      setAmountInput('100');
      setError(null);
      setSubmitting(false);
    }
  }, [color]);

  if (!color || !round) return null;

  const ui = COLOR_UI[color];
  const multiplier = getActiveMultiplier(user.rankTier, color);
  const parsedAmount = Number(amountInput);
  const isAmountValid =
    Number.isFinite(parsedAmount) &&
    parsedAmount >= MIN_BET_AMOUNT &&
    parsedAmount <= MAX_BET_AMOUNT;
  const hasSufficientBalance = isAmountValid && parsedAmount <= user.balance;
  const potentialWin = isAmountValid
    ? Math.round(parsedAmount * multiplier * 100) / 100
    : 0;

  const isLocked = round.isLocked || round.status !== 'OPEN';

  const handleSubmit = async () => {
    setError(null);
    if (!isAmountValid) {
      setError(`Enter an amount between ₹${MIN_BET_AMOUNT} and ₹${MAX_BET_AMOUNT}.`);
      return;
    }
    if (!hasSufficientBalance) {
      setError('Insufficient balance. Add money to your wallet.');
      return;
    }
    if (isLocked) {
      setError('Betting is locked for this round.');
      return;
    }

    setSubmitting(true);
    try {
      await onConfirm(parsedAmount);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to place bet');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="animate-slide-up w-full max-w-[480px] rounded-t-3xl border border-zinc-800 bg-zinc-900 p-5 pb-7 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className={`h-5 w-5 rounded-full ${ui.dotClass}`} />
            <div>
              <h3 className="text-lg font-bold text-white">
                Predict {ui.label}
              </h3>
              <p className="font-mono-num text-xs text-zinc-400">
                Round #{round.roundCode} • {ui.numbersLabel}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            aria-label="Close bet sheet"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Active Rank Multiplier Info */}
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/90 px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <RankBadge rank={user.rankTier} compact />
            <span className="text-xs text-zinc-300">Active Rank Multiplier</span>
          </div>
          <span className="font-mono-num text-base font-bold text-emerald-400">
            {multiplier}x
          </span>
        </div>

        {/* Quick-select chips */}
        <div className="mb-3">
          <label className="mb-2 block text-xs font-medium text-zinc-400">
            Select Investment (₹{MIN_BET_AMOUNT} – ₹{MAX_BET_AMOUNT})
          </label>
          <div className="grid grid-cols-5 gap-2">
            {QUICK_BET_CHIPS.map((chip) => {
              const selected = parsedAmount === chip;
              return (
                <button
                  key={chip}
                  type="button"
                  onClick={() => {
                    soundFx.tap(user.soundEnabled);
                    setAmountInput(String(chip));
                    setError(null);
                  }}
                  className={`font-mono-num rounded-xl border py-2 text-xs font-bold transition ${
                    selected
                      ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                      : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                  }`}
                >
                  ₹{chip}
                </button>
              );
            })}
          </div>
        </div>

        {/* Custom numeric input */}
        <div className="mb-4">
          <div className="relative flex items-center">
            <span className="absolute left-3.5 text-base font-bold text-zinc-400">
              ₹
            </span>
            <input
              type="number"
              inputMode="numeric"
              min={MIN_BET_AMOUNT}
              max={MAX_BET_AMOUNT}
              step={1}
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                setError(null);
              }}
              placeholder="Enter amount (10 - 1000)"
              className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 py-3 pl-8 pr-28 text-base font-bold text-white outline-none transition focus:border-emerald-500"
            />
            <span className="absolute right-3 text-[11px] text-zinc-400">
              Bal: {formatINR(user.balance)}
            </span>
          </div>
        </div>

        {/* Live Potential Winning Calculation */}
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/70 p-3.5">
          <div className="flex items-center gap-2 text-xs text-zinc-300">
            <Sparkles className="h-4 w-4 text-amber-400" />
            <span>Potential Winning</span>
          </div>
          <div className="text-right">
            <p className="font-mono-num text-lg font-extrabold text-emerald-400">
              {formatINR(potentialWin)}
            </p>
            {isAmountValid && (
              <p className="font-mono-num text-[10px] text-zinc-500">
                ₹{parsedAmount} × {multiplier}x
              </p>
            )}
          </div>
        </div>

        {/* Error / Insufficient Balance Callout */}
        {error && (
          <div className="mb-3 flex items-center justify-between gap-2 rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
            <span className="flex items-center gap-1.5">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {error}
            </span>
            {!hasSufficientBalance && isAmountValid && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onGoToWallet();
                }}
                className="inline-flex shrink-0 items-center gap-0.5 font-semibold text-emerald-300 underline"
              >
                Add ₹ <ArrowUpRight className="h-3 w-3" />
              </button>
            )}
          </div>
        )}

        <button
          type="button"
          disabled={submitting || isLocked}
          onClick={handleSubmit}
          className={`w-full rounded-2xl border py-3.5 text-sm font-extrabold tracking-wide transition active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 ${ui.buttonClass} ${ui.glowClass}`}
        >
          {isLocked
            ? 'Round Locked — Calculating Result...'
            : submitting
              ? 'Placing Bet...'
              : `Confirm Bet • ${formatINR(isAmountValid ? parsedAmount : 0)}`}
        </button>
      </div>
    </div>
  );
}
