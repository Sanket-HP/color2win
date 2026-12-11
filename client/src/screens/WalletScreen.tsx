import {
  ArrowDownLeft,
  ArrowUpRight,
  CheckCircle2,
  CreditCard,
  Loader2,
  Receipt,
  ShieldCheck,
  Wallet as WalletIcon,
  X,
} from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AppLogo } from '../components/AppLogo';
import { useApp } from '../context/AppContext';
import { formatINR, QUICK_DEPOSIT_AMOUNTS } from '../lib/gameConstants';
import type { WalletTransactionRecord } from '../types';

const UPI_APPS = [
  { id: 'GPay UPI', label: 'Google Pay' },
  { id: 'PhonePe UPI', label: 'PhonePe' },
  { id: 'Paytm UPI', label: 'Paytm' },
  { id: 'BHIM UPI', label: 'Any UPI App' },
];

export function WalletScreen() {
  const { user, transactions, depositMoney, withdrawMoney } = useApp();

  const [mode, setMode] = useState<'deposit' | 'withdraw'>('deposit');

  // Deposit state
  const [depositInput, setDepositInput] = useState('500');
  const [checkoutAmount, setCheckoutAmount] = useState<number | null>(null);
  const [selectedUpiApp, setSelectedUpiApp] = useState(UPI_APPS[0].id);
  const [depositBusy, setDepositBusy] = useState(false);
  const [depositError, setDepositError] = useState<string | null>(null);
  const [depositSuccess, setDepositSuccess] = useState<string | null>(null);

  // Withdraw state
  const [upiId, setUpiId] = useState('');
  const [withdrawInput, setWithdrawInput] = useState('');
  const [withdrawBusy, setWithdrawBusy] = useState(false);
  const [withdrawError, setWithdrawError] = useState<string | null>(null);
  const [withdrawSuccess, setWithdrawSuccess] = useState<string | null>(null);

  if (!user) return null;

  const openSimulatedCheckout = (e: FormEvent) => {
    e.preventDefault();
    setDepositError(null);
    setDepositSuccess(null);
    const amt = Number(depositInput);
    if (!Number.isFinite(amt) || amt < 10 || amt > 100000) {
      setDepositError('Enter a deposit amount between ₹10 and ₹1,00,000.');
      return;
    }
    setCheckoutAmount(Math.round(amt * 100) / 100);
  };

  const confirmSimulatedPayment = async () => {
    if (!checkoutAmount) return;
    setDepositBusy(true);
    setDepositError(null);

    try {
      // Brief gateway handshake simulation
      await new Promise((r) => setTimeout(r, 650));
      const tx = await depositMoney(checkoutAmount, selectedUpiApp);
      setCheckoutAmount(null);
      setDepositSuccess(
        `${formatINR(tx.amount)} credited via ${selectedUpiApp} (Ref: ${tx.referenceId})`,
      );
    } catch (err) {
      setDepositError(err instanceof Error ? err.message : 'Deposit failed.');
      setCheckoutAmount(null);
    } finally {
      setDepositBusy(false);
    }
  };

  const handleWithdraw = async (e: FormEvent) => {
    e.preventDefault();
    setWithdrawError(null);
    setWithdrawSuccess(null);

    const amt = Number(withdrawInput);
    if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(upiId.trim())) {
      setWithdrawError('Enter a valid UPI ID (e.g., player@upi).');
      return;
    }
    if (!Number.isFinite(amt) || amt < 10) {
      setWithdrawError('Minimum withdrawal amount is ₹10.');
      return;
    }
    if (amt > user.balance) {
      setWithdrawError(
        `Insufficient balance. Available: ${formatINR(user.balance)}.`,
      );
      return;
    }

    setWithdrawBusy(true);
    try {
      const tx = await withdrawMoney(amt, upiId.trim());
      setWithdrawInput('');
      setWithdrawSuccess(
        `Withdrawal of ${formatINR(tx.amount)} to ${tx.upiId} submitted (PENDING).`,
      );
    } catch (err) {
      setWithdrawError(err instanceof Error ? err.message : 'Withdrawal failed.');
    } finally {
      setWithdrawBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-24">
      <header className="flex items-center justify-between pt-2">
        <div>
          <h1 className="text-xl font-extrabold text-white">Wallet</h1>
          <p className="text-xs text-zinc-400">
            Instant UPI deposits & immutable ledger
          </p>
        </div>
        <div className="flex h-10 w-10 items-center justify-center rounded-2xl border border-zinc-800 bg-zinc-900 text-emerald-400">
          <WalletIcon className="h-5 w-5" />
        </div>
      </header>

      {/* Balance Card */}
      <section className="relative overflow-hidden rounded-3xl border border-emerald-500/25 bg-gradient-to-br from-zinc-900 via-zinc-900 to-emerald-950/30 p-5 shadow-xl">
        <div className="flex items-start justify-between">
          <div>
            <p className="text-xs font-medium uppercase tracking-wider text-zinc-400">
              Color2Win Wallet • Available
            </p>
            <p className="font-mono-num mt-1 text-3xl font-extrabold tracking-tight text-white">
              {formatINR(user.balance)}
            </p>
          </div>
          <AppLogo size="sm" className="opacity-90" />
        </div>

        <div className="mt-4 grid grid-cols-2 gap-3 border-t border-zinc-800/80 pt-3.5">
          <div>
            <p className="text-[11px] text-zinc-400">Withdrawable Winnings</p>
            <p className="font-mono-num mt-0.5 text-base font-bold text-emerald-400">
              {formatINR(user.withdrawableBalance)}
            </p>
          </div>
          <div>
            <p className="text-[11px] text-zinc-400">Total Won</p>
            <p className="font-mono-num mt-0.5 text-base font-bold text-amber-300">
              {formatINR(user.totalWon)}
            </p>
          </div>
        </div>
      </section>

      {/* Deposit / Withdraw Switcher */}
      <section className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="mb-4 grid grid-cols-2 gap-1.5 rounded-2xl bg-zinc-950 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('deposit');
              setWithdrawError(null);
              setWithdrawSuccess(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              mode === 'deposit'
                ? 'bg-emerald-500 text-zinc-950 shadow'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <ArrowDownLeft className="h-4 w-4" />
            Add Money
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('withdraw');
              setDepositError(null);
              setDepositSuccess(null);
            }}
            className={`flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-bold transition ${
              mode === 'withdraw'
                ? 'bg-zinc-800 text-white shadow'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <ArrowUpRight className="h-4 w-4" />
            Withdraw
          </button>
        </div>

        {mode === 'deposit' ? (
          <form onSubmit={openSimulatedCheckout} className="space-y-3.5">
            <div className="grid grid-cols-4 gap-2">
              {QUICK_DEPOSIT_AMOUNTS.map((amt) => {
                const active = Number(depositInput) === amt;
                return (
                  <button
                    key={amt}
                    type="button"
                    onClick={() => {
                      setDepositInput(String(amt));
                      setDepositError(null);
                    }}
                    className={`font-mono-num rounded-xl border py-2 text-xs font-bold transition ${
                      active
                        ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-300 hover:border-zinc-700'
                    }`}
                  >
                    +₹{amt}
                  </button>
                );
              })}
            </div>

            <div className="relative flex items-center">
              <span className="absolute left-3.5 text-base font-bold text-zinc-400">
                ₹
              </span>
              <input
                type="number"
                inputMode="numeric"
                min={10}
                max={100000}
                value={depositInput}
                onChange={(e) => {
                  setDepositInput(e.target.value);
                  setDepositError(null);
                }}
                placeholder="Custom amount (min ₹10)"
                className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 py-3 pl-8 pr-4 text-base font-bold text-white outline-none transition focus:border-emerald-500"
              />
            </div>

            {depositError && (
              <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {depositError}
              </p>
            )}
            {depositSuccess && (
              <p className="flex items-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-xs text-emerald-300">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {depositSuccess}
              </p>
            )}

            <button
              type="submit"
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 py-3.5 text-sm font-extrabold text-zinc-950 shadow-[0_0_24px_-4px_rgba(16,185,129,0.5)] transition hover:brightness-105 active:scale-[0.99]"
            >
              <CreditCard className="h-4 w-4" />
              Proceed to UPI Checkout
            </button>
          </form>
        ) : (
          <form onSubmit={handleWithdraw} className="space-y-3.5">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-zinc-400">
                UPI ID
              </label>
              <input
                type="text"
                value={upiId}
                onChange={(e) => {
                  setUpiId(e.target.value);
                  setWithdrawError(null);
                }}
                placeholder="name@upi"
                className="w-full rounded-xl border border-zinc-800 bg-zinc-950 px-3.5 py-3 text-sm font-medium text-white outline-none transition focus:border-emerald-500"
              />
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between text-xs">
                <span className="font-medium text-zinc-400">Amount</span>
                <button
                  type="button"
                  onClick={() => setWithdrawInput(String(Math.floor(user.balance)))}
                  className="font-semibold text-emerald-400 hover:text-emerald-300"
                >
                  Max: {formatINR(user.balance)}
                </button>
              </div>
              <div className="relative flex items-center">
                <span className="absolute left-3.5 text-base font-bold text-zinc-400">
                  ₹
                </span>
                <input
                  type="number"
                  inputMode="numeric"
                  min={10}
                  value={withdrawInput}
                  onChange={(e) => {
                    setWithdrawInput(e.target.value);
                    setWithdrawError(null);
                  }}
                  placeholder="Enter withdrawal amount"
                  className="font-mono-num w-full rounded-xl border border-zinc-800 bg-zinc-950 py-3 pl-8 pr-4 text-base font-bold text-white outline-none transition focus:border-emerald-500"
                />
              </div>
            </div>

            {withdrawError && (
              <p className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                {withdrawError}
              </p>
            )}
            {withdrawSuccess && (
              <p className="flex items-center gap-1.5 rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-xs text-amber-200">
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                {withdrawSuccess}
              </p>
            )}

            <button
              type="submit"
              disabled={withdrawBusy}
              className="flex w-full items-center justify-center gap-2 rounded-2xl border border-zinc-700 bg-zinc-800 py-3.5 text-sm font-extrabold text-white transition hover:bg-zinc-700 disabled:opacity-50"
            >
              {withdrawBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Submitting...
                </>
              ) : (
                'Request Instant Withdrawal'
              )}
            </button>
          </form>
        )}
      </section>

      {/* Immutable Transaction Ledger */}
      <section className="rounded-3xl border border-zinc-800 bg-zinc-900/70 p-4">
        <div className="mb-3 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Receipt className="h-4 w-4 text-zinc-400" />
            <h2 className="text-sm font-bold text-white">Transaction Ledger</h2>
          </div>
          <span className="text-[11px] text-zinc-500">
            {transactions.length} entries
          </span>
        </div>

        <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
          {transactions.length === 0 ? (
            <p className="py-8 text-center text-xs text-zinc-500">
              No transactions yet. Add money to start playing!
            </p>
          ) : (
            transactions.map((tx) => <TransactionRow key={tx.id} tx={tx} />)
          )}
        </div>
      </section>

      {/* Simulated UPI Gateway Checkout Modal */}
      {checkoutAmount !== null && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center"
          onClick={() => !depositBusy && setCheckoutAmount(null)}
        >
          <div
            className="animate-slide-up w-full max-w-[480px] rounded-t-3xl border border-zinc-800 bg-zinc-900 p-5 pb-7 shadow-2xl sm:rounded-3xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-4 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <AppLogo size="sm" />
                <div>
                  <h3 className="flex items-center gap-1.5 text-base font-bold text-white">
                    Simulated UPI Checkout
                    <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  </h3>
                  <p className="text-[11px] text-zinc-400">
                    Test Payment Gateway • Atomic Credit
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={depositBusy}
                onClick={() => setCheckoutAmount(null)}
                className="rounded-full p-2 text-zinc-400 hover:bg-zinc-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mb-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-4 text-center">
              <p className="text-xs text-zinc-400">Payable Amount</p>
              <p className="font-mono-num mt-1 text-2xl font-extrabold text-emerald-400">
                {formatINR(checkoutAmount)}
              </p>
            </div>

            <div className="mb-4 space-y-2">
              <p className="text-xs font-medium text-zinc-400">
                Choose UPI Method
              </p>
              <div className="grid grid-cols-2 gap-2">
                {UPI_APPS.map((app) => (
                  <button
                    key={app.id}
                    type="button"
                    onClick={() => setSelectedUpiApp(app.id)}
                    className={`rounded-xl border px-3 py-2.5 text-left text-xs font-semibold transition ${
                      selectedUpiApp === app.id
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-300'
                        : 'border-zinc-800 bg-zinc-950 text-zinc-300'
                    }`}
                  >
                    {app.label}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={depositBusy}
              onClick={() => void confirmSimulatedPayment()}
              className="flex w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-emerald-500 to-emerald-400 py-3.5 text-sm font-extrabold text-zinc-950 transition hover:brightness-105 disabled:opacity-60"
            >
              {depositBusy ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" /> Confirming UPI
                  Payment...
                </>
              ) : (
                `Pay ${formatINR(checkoutAmount)} Now`
              )}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

function TransactionRow({ tx }: { tx: WalletTransactionRecord }) {
  const isCredit = tx.direction === 'CREDIT';

  const statusStyles: Record<WalletTransactionRecord['status'], string> = {
    COMPLETED: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
    PENDING: 'border-amber-500/30 bg-amber-500/10 text-amber-300',
    FAILED: 'border-rose-500/30 bg-rose-500/10 text-rose-300',
  };

  const typeLabel: Record<WalletTransactionRecord['type'], string> = {
    DEPOSIT: 'Deposit',
    BET_PLACED: 'Bet Placed',
    ROUND_WIN: 'Round Win',
    WITHDRAWAL: 'Withdrawal',
    WELCOME_BONUS: 'Welcome Bonus',
  };

  const multiplierMeta =
    tx.type === 'ROUND_WIN' && typeof tx.metadata?.multiplier === 'number'
      ? `${tx.metadata.multiplier}x • ${String(tx.metadata.rankTier ?? '')}`
      : null;

  return (
    <div className="flex items-start justify-between gap-3 rounded-2xl border border-zinc-800/80 bg-zinc-950/70 p-3">
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-bold text-white">
            {typeLabel[tx.type]}
          </span>
          <span
            className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${statusStyles[tx.status]}`}
          >
            {tx.status}
          </span>
          {multiplierMeta && (
            <span className="rounded-full bg-zinc-800 px-2 py-0.5 text-[10px] font-semibold text-amber-300">
              {multiplierMeta}
            </span>
          )}
        </div>
        <p className="mt-1 truncate text-[11px] text-zinc-400">
          {tx.description}
        </p>
        <p className="font-mono-num mt-0.5 text-[10px] text-zinc-500">
          {new Date(tx.createdAt).toLocaleString('en-IN', {
            day: '2-digit',
            month: 'short',
            hour: '2-digit',
            minute: '2-digit',
          })}
          {tx.referenceId ? ` • ${tx.referenceId.slice(0, 12)}` : ''}
        </p>
      </div>

      <div className="shrink-0 text-right">
        <p
          className={`font-mono-num text-sm font-extrabold ${
            isCredit ? 'text-emerald-400' : 'text-rose-400'
          }`}
        >
          {isCredit ? '+' : '-'}
          {formatINR(tx.amount)}
        </p>
        <p className="font-mono-num text-[10px] text-zinc-500">
          Bal: {formatINR(tx.balanceAfter)}
        </p>
      </div>
    </div>
  );
}
