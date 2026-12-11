import {
  Check,
  Clock,
  Copy,
  Flame,
  History,
  Lock,
  Plus,
  ShieldCheck,
  Trophy,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useState } from 'react';
import { BetBottomSheet } from '../components/BetBottomSheet';
import { RankBadge } from '../components/RankBadge';
import { VerifySeedModal } from '../components/VerifySeedModal';
import { useApp } from '../context/AppContext';
import {
  COLOR_UI,
  formatCountdown,
  formatINR,
  getActiveMultiplier,
} from '../lib/gameConstants';
import { soundFx } from '../lib/sound';
import type { ColorChoice, PublicRound } from '../types';

export function GameScreen() {
  const {
    user,
    currentRound,
    myBets,
    history,
    leaderboard,
    socketConnected,
    setActiveScreen,
    placeBet,
  } = useApp();

  const [selectedColor, setSelectedColor] = useState<ColorChoice | null>(null);
  const [activeTab, setActiveTab] = useState<'rankings' | 'history'>('rankings');
  const [verifyRound, setVerifyRound] = useState<PublicRound | null>(null);
  const [copiedHash, setCopiedHash] = useState(false);

  if (!user) return null;

  const remaining = currentRound?.remainingSeconds ?? 0;
  const isLocked = !currentRound || currentRound.isLocked || remaining <= 15;
  const progressPct = Math.min(100, Math.max(0, (remaining / 60) * 100));

  const copySeedHash = async () => {
    if (!currentRound?.serverSeedHash) return;
    try {
      await navigator.clipboard.writeText(currentRound.serverSeedHash);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1500);
    } catch {
      // Ignore clipboard error
    }
  };

  const handleOpenBet = (color: ColorChoice) => {
    if (isLocked) return;
    soundFx.tap(user.soundEnabled);
    setSelectedColor(color);
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Top Header */}
      <header className="sticky top-0 z-20 -mx-4 flex items-center justify-between border-b border-zinc-800/80 bg-zinc-950/90 px-4 py-3 backdrop-blur-md">
        <div className="flex items-center gap-2">
          <div className="flex h-8 w-8 items-center justify-center rounded-xl border border-zinc-800 bg-zinc-900">
            <div className="grid grid-cols-3 gap-0.5">
              <span className="h-2.5 w-1 rounded-full bg-emerald-400" />
              <span className="h-2.5 w-1 rounded-full bg-fuchsia-400" />
              <span className="h-2.5 w-1 rounded-full bg-rose-500" />
            </div>
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-extrabold tracking-tight text-white">
                Color<span className="text-emerald-400">2</span>Win
              </span>
              {socketConnected ? (
                <Wifi className="h-3 w-3 text-emerald-400" aria-label="Live" />
              ) : (
                <WifiOff className="h-3 w-3 text-amber-400" aria-label="Reconnecting" />
              )}
            </div>
            <div className="mt-0.5">
              <RankBadge rank={user.rankTier} compact />
            </div>
          </div>
        </div>

        {/* Balance Pill with quick + */}
        <button
          type="button"
          onClick={() => setActiveScreen('wallet')}
          className="flex items-center gap-2 rounded-full border border-zinc-800 bg-zinc-900 py-1 pl-3 pr-1 transition hover:border-emerald-500/50"
        >
          <span className="font-mono-num text-sm font-bold text-white">
            {formatINR(user.balance)}
          </span>
          <span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-500 text-zinc-950">
            <Plus className="h-3.5 w-3.5 stroke-[2.5]" />
          </span>
        </button>
      </header>

      {/* Live Round Card */}
      <section className="relative overflow-hidden rounded-3xl border border-zinc-800 bg-gradient-to-b from-zinc-900 to-zinc-950 p-4 shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-zinc-400">
              <span
                className={`h-2 w-2 rounded-full ${
                  isLocked
                    ? 'animate-ping bg-amber-400'
                    : 'animate-pulse bg-emerald-400'
                }`}
              />
              {isLocked ? 'Locked • Drawing' : 'Live Round'}
            </span>
            <h2 className="font-mono-num mt-0.5 text-xl font-extrabold text-white">
              #{currentRound?.roundCode ?? '--------'}
            </h2>
          </div>

          {/* Synchronized 60s Countdown */}
          <div className="text-right">
            <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
              <Clock className="h-3 w-3" /> Countdown
            </span>
            <div
              className={`font-mono-num mt-0.5 rounded-xl border px-3 py-1 text-2xl font-extrabold tracking-tight ${
                isLocked
                  ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                  : 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
              }`}
            >
              {formatCountdown(remaining)}
            </div>
          </div>
        </div>

        {/* Countdown Progress Bar */}
        <div className="mt-3.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className={`h-full rounded-full transition-all duration-700 ${
              isLocked
                ? 'bg-gradient-to-r from-rose-500 to-amber-500'
                : 'bg-gradient-to-r from-emerald-500 to-emerald-300'
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {/* Provably Fair SHA-256 Seed Hash */}
        <div className="mt-3 flex items-center justify-between gap-2 rounded-xl border border-zinc-800/80 bg-zinc-950/70 px-3 py-2 text-[11px]">
          <div className="flex min-w-0 items-center gap-1.5 text-zinc-400">
            <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-400" />
            <span className="shrink-0">Seed Hash:</span>
            <span className="font-mono-num truncate text-zinc-200">
              {currentRound?.serverSeedHash ?? 'Generating...'}
            </span>
          </div>
          <button
            type="button"
            onClick={copySeedHash}
            className="inline-flex shrink-0 items-center gap-1 text-emerald-400 hover:text-emerald-300"
          >
            {copiedHash ? (
              <>
                <Check className="h-3 w-3" /> Copied
              </>
            ) : (
              <>
                <Copy className="h-3 w-3" /> Copy
              </>
            )}
          </button>
        </div>
      </section>

      {/* Color Prediction & Betting Panel */}
      <section className="relative rounded-3xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-bold text-white">Predict Color</h3>
            <p className="text-[11px] text-zinc-400">
              Tap a color to invest ₹10 – ₹1,000
            </p>
          </div>
          <div className="flex items-center gap-1 rounded-full border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px]">
            <Flame className="h-3.5 w-3.5 text-amber-400" />
            <span className="text-zinc-300">Streak:</span>
            <span className="font-mono-num font-bold text-white">
              {user.winStreak}
            </span>
          </div>
        </div>

        {/* Three Large Tactile Color Buttons */}
        <div className="relative">
          <div className="grid grid-cols-3 gap-2.5">
            {(['GREEN', 'VIOLET', 'RED'] as ColorChoice[]).map((color) => {
              const ui = COLOR_UI[color];
              const mult = getActiveMultiplier(user.rankTier, color);
              const baseLabel = color === 'VIOLET' ? '4.5x' : 'Base 1.8x';

              return (
                <button
                  key={color}
                  type="button"
                  disabled={isLocked}
                  onClick={() => handleOpenBet(color)}
                  className={`group relative flex flex-col items-center justify-between rounded-2xl border px-2 py-4 transition active:scale-[0.97] disabled:cursor-not-allowed disabled:opacity-40 ${ui.buttonClass} ${ui.glowClass}`}
                >
                  <span className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                    {baseLabel}
                  </span>
                  <span className="my-1.5 text-base font-extrabold tracking-tight">
                    {ui.label}
                  </span>
                  <span className="font-mono-num rounded-full bg-black/25 px-2 py-0.5 text-xs font-bold">
                    {mult}x
                  </span>
                </button>
              );
            })}
          </div>

          {/* Final 15s Lockout Overlay */}
          {isLocked && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center rounded-2xl border border-amber-500/30 bg-zinc-950/80 backdrop-blur-[2px]">
              <div className="flex items-center gap-2 rounded-full border border-amber-500/40 bg-amber-500/15 px-4 py-1.5 text-xs font-bold text-amber-300 shadow-lg">
                <Lock className="h-3.5 w-3.5 animate-pulse" />
                Calculating Result...
              </div>
              <p className="mt-1.5 text-[11px] text-zinc-400">
                Bets locked for final 15 seconds
              </p>
            </div>
          )}
        </div>

        {/* Active Bets in Current Round */}
        {myBets.length > 0 && (
          <div className="mt-4 space-y-2 border-t border-zinc-800/80 pt-3">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
              Your Active Bets (#{currentRound?.roundCode})
            </p>
            <div className="space-y-1.5">
              {myBets.map((bet) => {
                const ui = COLOR_UI[bet.color];
                return (
                  <div
                    key={bet.id}
                    className="flex items-center justify-between rounded-xl border border-zinc-800 bg-zinc-950/80 px-3 py-2 text-xs"
                  >
                    <div className="flex items-center gap-2">
                      <span className={`h-2.5 w-2.5 rounded-full ${ui.dotClass}`} />
                      <span className="font-semibold text-white">
                        {ui.label}
                      </span>
                      <span className="font-mono-num text-zinc-400">
                        {formatINR(bet.amount)} × {bet.multiplier}x
                      </span>
                    </div>
                    <span className="font-mono-num font-bold text-emerald-400">
                      Win {formatINR(bet.potentialPayout)}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Live Ranking & History Tabs */}
      <section className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="mb-3 grid grid-cols-2 gap-1.5 rounded-2xl bg-zinc-950 p-1">
          <button
            type="button"
            onClick={() => setActiveTab('rankings')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              activeTab === 'rankings'
                ? 'bg-zinc-800 text-white shadow'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Trophy className="h-3.5 w-3.5 text-amber-400" />
            Rankings
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('history')}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2 text-xs font-bold transition ${
              activeTab === 'history'
                ? 'bg-zinc-800 text-white shadow'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <History className="h-3.5 w-3.5 text-emerald-400" />
            Round History
          </button>
        </div>

        {activeTab === 'rankings' ? (
          <div className="space-y-2">
            {leaderboard.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-500">
                No rankings yet. Place a bet to climb the board!
              </p>
            ) : (
              leaderboard.map((entry) => {
                const isMe = entry.userId === user.id;
                return (
                  <div
                    key={entry.userId}
                    className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 ${
                      isMe
                        ? 'border-emerald-500/40 bg-emerald-500/10'
                        : 'border-zinc-800/80 bg-zinc-950/60'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        className={`font-mono-num flex h-6 w-6 items-center justify-center rounded-lg text-xs font-bold ${
                          entry.rankPosition === 1
                            ? 'bg-amber-500/20 text-amber-300'
                            : entry.rankPosition === 2
                              ? 'bg-slate-400/20 text-slate-200'
                              : entry.rankPosition === 3
                                ? 'bg-orange-500/20 text-orange-300'
                                : 'bg-zinc-800 text-zinc-400'
                        }`}
                      >
                        {entry.rankPosition}
                      </span>
                      <div>
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-bold text-white">
                            {isMe ? 'You' : entry.displayName}
                          </span>
                          <RankBadge rank={entry.rankTier} compact />
                        </div>
                        <p className="font-mono-num text-[10px] text-zinc-400">
                          {entry.maskedMobile} • 🔥 {entry.winStreak} streak
                        </p>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className="font-mono-num text-xs font-extrabold text-emerald-400">
                        {formatINR(entry.totalWon)}
                      </p>
                      <p className="text-[10px] text-zinc-500">Total Won</p>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        ) : (
          <div className="space-y-2">
            {history.length === 0 ? (
              <p className="py-6 text-center text-xs text-zinc-500">
                First round in progress — history will appear once settled.
              </p>
            ) : (
              history.map((round) => {
                const ui = round.winningColor
                  ? COLOR_UI[round.winningColor]
                  : null;
                return (
                  <div
                    key={round.id}
                    className="flex items-center justify-between rounded-2xl border border-zinc-800/80 bg-zinc-950/60 px-3 py-2.5"
                  >
                    <div className="flex items-center gap-3">
                      <span
                        className={`flex h-8 w-8 items-center justify-center rounded-xl border text-xs font-extrabold ${
                          ui ? ui.pillClass : 'border-zinc-700 text-zinc-400'
                        }`}
                      >
                        {round.winningNumber ?? '-'}
                      </span>
                      <div>
                        <p className="font-mono-num text-xs font-bold text-white">
                          #{round.roundCode}
                        </p>
                        <div className="mt-0.5 flex items-center gap-1.5">
                          {ui && (
                            <span
                              className={`h-2 w-2 rounded-full ${ui.dotClass}`}
                            />
                          )}
                          <span className="text-[11px] text-zinc-400">
                            {ui?.label ?? 'Pending'}
                          </span>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => setVerifyRound(round)}
                      className="inline-flex items-center gap-1 rounded-xl border border-zinc-800 bg-zinc-900 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-400 transition hover:border-emerald-500/40"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Verify Seed
                    </button>
                  </div>
                );
              })
            )}
          </div>
        )}
      </section>

      {/* Bottom Sheet Bet Modal */}
      <BetBottomSheet
        color={selectedColor}
        round={currentRound}
        user={user}
        onClose={() => setSelectedColor(null)}
        onConfirm={async (amount) => {
          if (!currentRound || !selectedColor) return;
          await placeBet(currentRound.id, selectedColor, amount);
        }}
        onGoToWallet={() => setActiveScreen('wallet')}
      />

      {/* Verify Seed Modal */}
      <VerifySeedModal
        round={verifyRound}
        onClose={() => setVerifyRound(null)}
      />
    </div>
  );
}
