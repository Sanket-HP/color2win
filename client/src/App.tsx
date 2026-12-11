import {
  Gamepad2,
  Loader2,
  Settings,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext';
import { COLOR_UI, formatINR } from './lib/gameConstants';
import { AuthScreen } from './screens/AuthScreen';
import { GameScreen } from './screens/GameScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { WalletScreen } from './screens/WalletScreen';
import type { AppScreen } from './types';

function MainShell() {
  const {
    booting,
    user,
    activeScreen,
    setActiveScreen,
    settlementBanner,
    dismissSettlementBanner,
  } = useApp();

  if (booting) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-3 text-zinc-400">
        <Loader2 className="h-7 w-7 animate-spin text-emerald-400" />
        <p className="text-xs font-medium tracking-wide">Loading Color2Win...</p>
      </div>
    );
  }

  // Screen 1: Unified Signup & Login Screen
  if (!user) {
    return <AuthScreen />;
  }

  const navItems: Array<{
    id: AppScreen;
    label: string;
    Icon: typeof Gamepad2;
  }> = [
    { id: 'home', label: 'Play', Icon: Gamepad2 },
    { id: 'wallet', label: 'Wallet', Icon: Wallet },
    { id: 'settings', label: 'Settings', Icon: Settings },
  ];

  return (
    <div className="relative min-h-dvh px-4">
      {/* Live Round Settlement Toast / Win Animation Banner */}
      {settlementBanner && (
        <div
          className={`fixed top-3 left-1/2 z-40 w-[calc(100%-2rem)] max-w-[448px] -translate-x-1/2 rounded-2xl border p-3.5 shadow-2xl backdrop-blur-md ${
            user.animationsEnabled ? 'animate-pop-in' : ''
          } ${
            settlementBanner.wonRound
              ? 'border-emerald-400/50 bg-emerald-950/90 text-emerald-100 shadow-[0_0_30px_-5px_rgba(16,185,129,0.65)]'
              : 'border-zinc-700 bg-zinc-900/95 text-zinc-200'
          }`}
        >
          <div className="flex items-start justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div
                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
                  settlementBanner.wonRound
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-zinc-800 text-zinc-400'
                }`}
              >
                <Sparkles className="h-4 w-4" />
              </div>
              <div>
                <p className="text-xs font-extrabold">
                  {settlementBanner.wonRound
                    ? `You Won ${formatINR(settlementBanner.totalPayout)}!`
                    : `Round #${settlementBanner.roundCode} Settled`}
                </p>
                <p className="mt-0.5 text-[11px] opacity-85">
                  Outcome:{' '}
                  <strong>
                    {COLOR_UI[settlementBanner.winningColor].label} (
                    {settlementBanner.winningNumber})
                  </strong>{' '}
                  • Streak: {settlementBanner.winStreak} (
                  {settlementBanner.newRankTier})
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={dismissSettlementBanner}
              className="rounded-full p-1 opacity-70 hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Active Authenticated Screen (Screens 2, 3, or 4) */}
      <main>
        {activeScreen === 'home' && <GameScreen />}
        {activeScreen === 'wallet' && <WalletScreen />}
        {activeScreen === 'settings' && <SettingsScreen />}
      </main>

      {/* Bottom Navigation Bar for the 3 Main Authenticated Screens */}
      <nav
        aria-label="Bottom Navigation"
        className="fixed bottom-0 left-1/2 z-30 w-full max-w-[480px] -translate-x-1/2 border-t border-zinc-800/90 bg-zinc-950/95 px-4 pb-[calc(0.5rem+env(safe-area-inset-bottom))] pt-2 backdrop-blur-lg"
      >
        <div className="grid grid-cols-3 gap-2">
          {navItems.map(({ id, label, Icon }) => {
            const active = activeScreen === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveScreen(id)}
                className={`flex flex-col items-center justify-center gap-1 rounded-2xl py-2 transition ${
                  active
                    ? 'bg-emerald-500/12 text-emerald-400'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Icon className={`h-5 w-5 ${active ? 'stroke-[2.3]' : ''}`} />
                <span className="text-[11px] font-bold">{label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}

export function App() {
  return (
    <AppProvider>
      <div className="min-h-dvh bg-zinc-950">
        {/* Mobile-first 480px centered frame on desktop */}
        <div className="mx-auto min-h-dvh w-full max-w-[480px] border-x border-zinc-900 bg-zinc-950 shadow-[0_0_80px_-20px_rgba(16,185,129,0.12)]">
          <MainShell />
        </div>
      </div>
    </AppProvider>
  );
}

export default App;
