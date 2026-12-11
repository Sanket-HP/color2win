import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  API_BASE_URL,
  apiRequest,
  getStoredToken,
  setStoredToken,
  SOCKET_BASE_URL,
} from '../lib/api';
import { signOutFirebase } from '../lib/firebaseAuth';
import { soundFx } from '../lib/sound';
import type {
  AppScreen,
  BetRecord,
  ColorChoice,
  LeaderboardEntry,
  PublicRound,
  RoundSettlementBanner,
  UserProfile,
  WalletTransactionRecord,
} from '../types';

interface AppContextValue {
  booting: boolean;
  user: UserProfile | null;
  activeScreen: AppScreen;
  setActiveScreen: (screen: AppScreen) => void;
  currentRound: PublicRound | null;
  myBets: BetRecord[];
  history: PublicRound[];
  leaderboard: LeaderboardEntry[];
  transactions: WalletTransactionRecord[];
  socketConnected: boolean;
  settlementBanner: RoundSettlementBanner | null;
  dismissSettlementBanner: () => void;
  completeAuth: (token: string, user: UserProfile) => void;
  logout: () => void;
  placeBet: (roundId: string, color: ColorChoice, amount: number) => Promise<BetRecord>;
  depositMoney: (amount: number, paymentChannel?: string) => Promise<WalletTransactionRecord>;
  withdrawMoney: (amount: number, upiId: string) => Promise<WalletTransactionRecord>;
  updatePreferences: (prefs: { soundEnabled?: boolean; animationsEnabled?: boolean }) => Promise<void>;
  refreshWallet: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [booting, setBooting] = useState(true);
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [activeScreen, setActiveScreen] = useState<AppScreen>('home');

  const [currentRound, setCurrentRound] = useState<PublicRound | null>(null);
  const [myBets, setMyBets] = useState<BetRecord[]>([]);
  const [history, setHistory] = useState<PublicRound[]>([]);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [transactions, setTransactions] = useState<WalletTransactionRecord[]>([]);
  const [socketConnected, setSocketConnected] = useState(false);
  const [settlementBanner, setSettlementBanner] =
    useState<RoundSettlementBanner | null>(null);

  const socketRef = useRef<Socket | null>(null);
  const userRef = useRef<UserProfile | null>(null);
  userRef.current = user;

  const bannerTimerRef = useRef<number | null>(null);

  const dismissSettlementBanner = useCallback(() => {
    setSettlementBanner(null);
    if (bannerTimerRef.current) {
      window.clearTimeout(bannerTimerRef.current);
      bannerTimerRef.current = null;
    }
  }, []);

  const refreshWallet = useCallback(async () => {
    const res = await apiRequest<{
      user: UserProfile;
      transactions: WalletTransactionRecord[];
    }>('/api/wallet');
    setUser(res.user);
    setTransactions(res.transactions);
  }, []);

  const fetchInitialData = useCallback(async () => {
    const [meRes, gameRes, walletRes] = await Promise.all([
      apiRequest<{ user: UserProfile }>('/api/user/me'),
      apiRequest<{
        currentRound: PublicRound | null;
        myBets: BetRecord[];
        history: PublicRound[];
        leaderboard: LeaderboardEntry[];
      }>('/api/game/state'),
      apiRequest<{
        user: UserProfile;
        transactions: WalletTransactionRecord[];
      }>('/api/wallet'),
    ]);

    setUser(meRes.user);
    setCurrentRound(gameRes.currentRound);
    setMyBets(gameRes.myBets);
    setHistory(gameRes.history);
    setLeaderboard(gameRes.leaderboard);
    setTransactions(walletRes.transactions);
  }, []);

  // Pre-warm Render backend silently on app open
  useEffect(() => {
    fetch(`${API_BASE_URL}/health`).catch(() => {});
  }, []);

  // Restore session on mount
  useEffect(() => {
    if (!token) {
      setBooting(false);
      return;
    }

    fetchInitialData()
      .catch(() => {
        setStoredToken(null);
        setToken(null);
        setUser(null);
      })
      .finally(() => {
        setBooting(false);
      });
  }, [token, fetchInitialData]);

  // Manage authenticated Socket.io connection
  useEffect(() => {
    if (!token || !user?.id) {
      if (socketRef.current) {
        socketRef.current.disconnect();
        socketRef.current = null;
      }
      setSocketConnected(false);
      return;
    }

    const socket = io(SOCKET_BASE_URL, {
      auth: { token },
      transports: ['websocket', 'polling'],
    });

    socketRef.current = socket;

    socket.on('connect', () => {
      setSocketConnected(true);
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on('round_started', (round: PublicRound) => {
      setCurrentRound(round);
      setMyBets((prev) => prev.filter((b) => b.roundId === round.id));
    });

    socket.on(
      'round_tick',
      (tick: {
        roundId: string;
        status: PublicRound['status'];
        remainingSeconds: number;
        isLocked: boolean;
      }) => {
        setCurrentRound((prev) => {
          if (!prev || prev.id !== tick.roundId) return prev;
          return {
            ...prev,
            status: tick.status,
            remainingSeconds: tick.remainingSeconds,
            isLocked: tick.isLocked,
          };
        });
      },
    );

    socket.on(
      'round_locked',
      (payload: { roundId: string; remainingSeconds: number }) => {
        setCurrentRound((prev) => {
          if (!prev || prev.id !== payload.roundId) return prev;
          return {
            ...prev,
            status: 'LOCKED',
            isLocked: true,
            remainingSeconds: payload.remainingSeconds,
          };
        });
      },
    );

    socket.on('round_result', (settledRound: PublicRound) => {
      setHistory((prev) => {
        const filtered = prev.filter((r) => r.id !== settledRound.id);
        return [settledRound, ...filtered].slice(0, 30);
      });
    });

    socket.on('leaderboard_update', (entries: LeaderboardEntry[]) => {
      setLeaderboard(entries);
    });

    socket.on('wallet_update', (payload: { user: UserProfile }) => {
      setUser(payload.user);
      void apiRequest<{
        user: UserProfile;
        transactions: WalletTransactionRecord[];
      }>('/api/wallet')
        .then((res) => setTransactions(res.transactions))
        .catch(() => undefined);
    });

    socket.on(
      'user_settled',
      (payload: {
        roundId: string;
        roundCode: string;
        winningColor: ColorChoice;
        winningNumber: number;
        user: UserProfile;
        bets: BetRecord[];
        totalPayout: number;
        wonRound: boolean;
      }) => {
        setUser(payload.user);
        setMyBets((prev) => {
          const settledMap = new Map(payload.bets.map((b) => [b.id, b]));
          return prev.map((b) => settledMap.get(b.id) ?? b);
        });

        const soundOn = payload.user.soundEnabled;
        if (payload.wonRound) {
          soundFx.win(soundOn);
        } else {
          soundFx.loss(soundOn);
        }

        setSettlementBanner({
          roundId: payload.roundId,
          roundCode: payload.roundCode,
          winningColor: payload.winningColor,
          winningNumber: payload.winningNumber,
          totalPayout: payload.totalPayout,
          wonRound: payload.wonRound,
          newRankTier: payload.user.rankTier,
          winStreak: payload.user.winStreak,
        });

        if (bannerTimerRef.current) {
          window.clearTimeout(bannerTimerRef.current);
        }
        bannerTimerRef.current = window.setTimeout(() => {
          setSettlementBanner(null);
        }, 6500);

        void apiRequest<{
          user: UserProfile;
          transactions: WalletTransactionRecord[];
        }>('/api/wallet')
          .then((res) => setTransactions(res.transactions))
          .catch(() => undefined);
      },
    );

    return () => {
      socket.disconnect();
      socketRef.current = null;
      setSocketConnected(false);
    };
  }, [token, user?.id]);

  const completeAuth = useCallback(
    (newToken: string, authedUser: UserProfile) => {
      setStoredToken(newToken);
      setToken(newToken);
      setUser(authedUser);
      setActiveScreen('home');
    },
    [],
  );

  const logout = useCallback(() => {
    void signOutFirebase();
    setStoredToken(null);
    setToken(null);
    setUser(null);
    setCurrentRound(null);
    setMyBets([]);
    setHistory([]);
    setLeaderboard([]);
    setTransactions([]);
    setSettlementBanner(null);
    setActiveScreen('home');
  }, []);

  const placeBet = useCallback(
    async (roundId: string, color: ColorChoice, amount: number) => {
      const res = await apiRequest<{ bet: BetRecord; user: UserProfile }>(
        '/api/game/bet',
        {
          method: 'POST',
          body: JSON.stringify({ roundId, color, amount }),
        },
      );
      setUser(res.user);
      setMyBets((prev) => [res.bet, ...prev]);
      soundFx.betConfirm(res.user.soundEnabled);
      void refreshWallet().catch(() => undefined);
      return res.bet;
    },
    [refreshWallet],
  );

  const depositMoney = useCallback(
    async (amount: number, paymentChannel = 'UPI_INSTANT') => {
      const res = await apiRequest<{
        user: UserProfile;
        transaction: WalletTransactionRecord;
      }>('/api/wallet/deposit', {
        method: 'POST',
        body: JSON.stringify({ amount, paymentChannel }),
      });
      setUser(res.user);
      setTransactions((prev) => [res.transaction, ...prev]);
      soundFx.win(res.user.soundEnabled);
      return res.transaction;
    },
    [],
  );

  const withdrawMoney = useCallback(async (amount: number, upiId: string) => {
    const res = await apiRequest<{
      user: UserProfile;
      transaction: WalletTransactionRecord;
    }>('/api/wallet/withdraw', {
      method: 'POST',
      body: JSON.stringify({ amount, upiId }),
    });
    setUser(res.user);
    setTransactions((prev) => [res.transaction, ...prev]);
    soundFx.betConfirm(res.user.soundEnabled);
    return res.transaction;
  }, []);

  const updatePreferences = useCallback(
    async (prefs: { soundEnabled?: boolean; animationsEnabled?: boolean }) => {
      const res = await apiRequest<{ user: UserProfile }>(
        '/api/user/preferences',
        {
          method: 'PATCH',
          body: JSON.stringify(prefs),
        },
      );
      setUser(res.user);
    },
    [],
  );

  return (
    <AppContext.Provider
      value={{
        booting,
        user,
        activeScreen,
        setActiveScreen,
        currentRound,
        myBets,
        history,
        leaderboard,
        transactions,
        socketConnected,
        settlementBanner,
        dismissSettlementBanner,
        completeAuth,
        logout,
        placeBet,
        depositMoney,
        withdrawMoney,
        updatePreferences,
        refreshWallet,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
