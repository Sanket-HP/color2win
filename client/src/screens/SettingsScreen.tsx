import {
  ChevronRight,
  Crown,
  FileText,
  Flame,
  LogOut,
  ShieldCheck,
  Sparkles,
  Volume2,
  X,
} from 'lucide-react';
import { useState } from 'react';
import { AppLogo } from '../components/AppLogo';
import { RankBadge } from '../components/RankBadge';
import { useApp } from '../context/AppContext';
import { formatMobileDisplay, getNextRankProgress } from '../lib/gameConstants';

export function SettingsScreen() {
  const { user, updatePreferences, logout } = useApp();
  const [infoModal, setInfoModal] = useState<'fair' | 'terms' | null>(null);

  if (!user) return null;

  const rankProgress = getNextRankProgress(user.winStreak);

  return (
    <div className="space-y-4 pb-24">
      <header className="pt-2">
        <h1 className="text-xl font-extrabold text-white">Settings & Rank</h1>
        <p className="text-xs text-zinc-400">
          Streak progression, preferences & fairness guide
        </p>
      </header>

      {/* Profile Summary */}
      <section className="rounded-3xl border border-zinc-800 bg-gradient-to-b from-zinc-900 to-zinc-950 p-5">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">
              Registered Mobile
            </p>
            <p className="font-mono-num mt-0.5 text-lg font-bold text-white">
              {formatMobileDisplay(user.mobileNumber)}
            </p>
            <p className="mt-0.5 text-xs text-zinc-500">{user.displayName}</p>
          </div>
          <RankBadge rank={user.rankTier} />
        </div>

        {/* Streak & Next Rank Progress Bar */}
        <div className="mt-4 rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3.5">
          <div className="mb-2 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1.5 font-semibold text-zinc-200">
              <Flame className="h-4 w-4 text-amber-400" />
              Current Win Streak:{' '}
              <strong className="font-mono-num text-white">
                {user.winStreak}
              </strong>
            </span>
            <span className="font-mono-num text-[11px] font-bold text-emerald-400">
              {rankProgress.progressPercent}%
            </span>
          </div>

          <div className="h-2 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-400 via-emerald-400 to-emerald-300 transition-all duration-500"
              style={{ width: `${Math.max(8, rankProgress.progressPercent)}%` }}
            />
          </div>

          <p className="mt-2 text-[11px] text-zinc-400">{rankProgress.label}</p>
        </div>
      </section>

      {/* Rank & Multiplier Rules Card */}
      <section className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="mb-3 flex items-center gap-2">
          <Crown className="h-4 w-4 text-amber-400" />
          <h2 className="text-sm font-bold text-white">
            Rank & Multiplier Rules
          </h2>
        </div>

        <div className="space-y-2 text-xs">
          {[
            {
              tier: 'BRONZE' as const,
              streak: '0 – 2 Win Streak',
              mult: '1.8x Green / Red',
              violet: '4.5x Violet',
            },
            {
              tier: 'SILVER' as const,
              streak: '3 – 4 Win Streak',
              mult: '1.95x Green / Red',
              violet: '4.5x Violet',
            },
            {
              tier: 'GOLD' as const,
              streak: '5+ Win Streak',
              mult: '2.1x Green / Red',
              violet: '4.5x Violet',
            },
          ].map((row) => {
            const active = user.rankTier === row.tier;
            return (
              <div
                key={row.tier}
                className={`flex items-center justify-between rounded-2xl border px-3 py-2.5 ${
                  active
                    ? 'border-emerald-500/40 bg-emerald-500/10'
                    : 'border-zinc-800/80 bg-zinc-950/60'
                }`}
              >
                <div className="flex items-center gap-2.5">
                  <RankBadge rank={row.tier} compact />
                  <span className="text-zinc-300">{row.streak}</span>
                </div>
                <div className="text-right">
                  <p className="font-mono-num font-bold text-emerald-400">
                    {row.mult}
                  </p>
                  <p className="font-mono-num text-[10px] text-fuchsia-300">
                    {row.violet}
                  </p>
                </div>
              </div>
            );
          })}
        </div>
        <p className="mt-2.5 text-[11px] text-zinc-500">
          Winning a round increases your streak by +1. Losing all bets in a
          round resets your streak to 0 (Bronze).
        </p>
      </section>

      {/* Preferences & Support */}
      <section className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-4">
        <h2 className="mb-3 text-sm font-bold text-white">
          Preferences & Support
        </h2>

        <div className="divide-y divide-zinc-800/80">
          {/* Sound Toggle */}
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-3">
              <Volume2 className="h-4 w-4 text-emerald-400" />
              <div>
                <p className="text-xs font-semibold text-white">
                  Sound Effects
                </p>
                <p className="text-[11px] text-zinc-400">
                  Audio cues on bets & wins
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={user.soundEnabled}
              onChange={(val) => void updatePreferences({ soundEnabled: val })}
              label="Toggle sound effects"
            />
          </div>

          {/* Animations Toggle */}
          <div className="flex items-center justify-between py-3">
            <div className="flex items-center gap-3">
              <Sparkles className="h-4 w-4 text-fuchsia-400" />
              <div>
                <p className="text-xs font-semibold text-white">
                  Win Animations
                </p>
                <p className="text-[11px] text-zinc-400">
                  Celebratory banners on round win
                </p>
              </div>
            </div>
            <ToggleSwitch
              checked={user.animationsEnabled}
              onChange={(val) =>
                void updatePreferences({ animationsEnabled: val })
              }
              label="Toggle win animations"
            />
          </div>

          {/* Provably Fair Guide */}
          <button
            type="button"
            onClick={() => setInfoModal('fair')}
            className="flex w-full items-center justify-between py-3.5 text-left transition hover:opacity-80"
          >
            <div className="flex items-center gap-3">
              <ShieldCheck className="h-4 w-4 text-emerald-400" />
              <div>
                <p className="text-xs font-semibold text-white">
                  Provably Fair Guide
                </p>
                <p className="text-[11px] text-zinc-400">
                  How SHA-256 & HMAC-SHA256 work
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-zinc-500" />
          </button>

          {/* Terms & Responsible Gaming */}
          <button
            type="button"
            onClick={() => setInfoModal('terms')}
            className="flex w-full items-center justify-between py-3.5 text-left transition hover:opacity-80"
          >
            <div className="flex items-center gap-3">
              <FileText className="h-4 w-4 text-zinc-400" />
              <div>
                <p className="text-xs font-semibold text-white">
                  Terms & Responsible Gaming
                </p>
                <p className="text-[11px] text-zinc-400">
                  18+ rules & fair play policy
                </p>
              </div>
            </div>
            <ChevronRight className="h-4 w-4 text-zinc-500" />
          </button>
        </div>
      </section>

      {/* Logout Button */}
      <button
        type="button"
        onClick={logout}
        className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-500/30 bg-rose-500/10 py-3.5 text-sm font-bold text-rose-300 transition hover:bg-rose-500/15"
      >
        <LogOut className="h-4 w-4" />
        Logout
      </button>

      {/* App Info Footer Card */}
      <section className="flex items-center justify-center rounded-3xl border border-zinc-800/80 bg-zinc-900/50 p-4">
        <AppLogo
          size="md"
          showText
          subtitle="v1.0.0 • Provably Fair Gaming"
        />
      </section>

      {/* Info Modals */}
      {infoModal && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center"
          onClick={() => setInfoModal(null)}
        >
          <div
            className="animate-slide-up w-full max-w-[480px] rounded-t-3xl border border-zinc-800 bg-zinc-900 p-5 pb-7 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-base font-bold text-white">
                {infoModal === 'fair'
                  ? 'Provably Fair System'
                  : 'Terms & Responsible Gaming'}
              </h3>
              <button
                type="button"
                onClick={() => setInfoModal(null)}
                className="rounded-full p-2 text-zinc-400 hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {infoModal === 'fair' ? (
              <div className="space-y-2.5 text-xs leading-relaxed text-zinc-300">
                <p>
                  Before each 60-second round opens, the server generates a
                  random 256-bit <code className="text-emerald-300">serverSeed</code>{' '}
                  and immediately broadcasts its SHA-256 hash (
                  <code className="text-emerald-300">serverSeedHash</code>).
                </p>
                <p>
                  Because SHA-256 is one-way, the outcome is cryptographically
                  committed before a single bet is placed.
                </p>
                <p>
                  At 60 seconds, the winning digit (0–9) is computed from{' '}
                  <code className="text-emerald-300">
                    HMAC-SHA256(serverSeed, roundCode)
                  </code>
                  :
                </p>
                <ul className="list-disc space-y-1 pl-4 text-zinc-400">
                  <li>
                    <strong className="text-fuchsia-300">Violet (4.5x):</strong>{' '}
                    Digit 0 or 5
                  </li>
                  <li>
                    <strong className="text-rose-300">Red (1.8x–2.1x):</strong>{' '}
                    Even digits (2, 4, 6, 8)
                  </li>
                  <li>
                    <strong className="text-emerald-300">
                      Green (1.8x–2.1x):
                    </strong>{' '}
                    Odd digits (1, 3, 7, 9)
                  </li>
                </ul>
                <p>
                  Tap <strong>Verify Seed</strong> on any past round in Round
                  History to audit the hash and HMAC directly in your browser.
                </p>
              </div>
            ) : (
              <div className="space-y-2.5 text-xs leading-relaxed text-zinc-300">
                <p>
                  Color2Win is strictly for users aged 18 and above. Play
                  responsibly and only wager amounts you can afford.
                </p>
                <p>
                  Every wager is strictly validated between ₹10 and ₹1,000 per
                  bet, and all wallet operations are recorded in an immutable
                  ACID ledger.
                </p>
                <p className="text-zinc-400">
                  Need a break? Log out anytime or limit your session deposits.
                </p>
              </div>
            )}

            <button
              type="button"
              onClick={() => setInfoModal(null)}
              className="mt-5 w-full rounded-xl bg-zinc-800 py-3 text-xs font-bold text-white hover:bg-zinc-700"
            >
              Got It
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border transition ${
        checked
          ? 'border-emerald-400/50 bg-emerald-500'
          : 'border-zinc-700 bg-zinc-800'
      }`}
    >
      <span
        className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition ${
          checked ? 'translate-x-6' : 'translate-x-1'
        }`}
      />
    </button>
  );
}
