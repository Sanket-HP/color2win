import { CheckCircle2, Copy, ShieldCheck, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { verifyRoundCryptographically } from '../lib/cryptoVerify';
import { COLOR_UI } from '../lib/gameConstants';
import type { PublicRound } from '../types';

export function VerifySeedModal({
  round,
  onClose,
}: {
  round: PublicRound | null;
  onClose: () => void;
}) {
  const [verification, setVerification] = useState<{
    computedSeedHash: string;
    seedHashMatches: boolean;
    computedHmac: string;
    computedNumber: number;
    computedColor: string;
    outcomeMatches: boolean;
  } | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (
      !round ||
      !round.serverSeed ||
      !round.winningColor ||
      round.winningNumber === null
    ) {
      setVerification(null);
      return;
    }

    let cancelled = false;
    void verifyRoundCryptographically({
      serverSeed: round.serverSeed,
      serverSeedHash: round.serverSeedHash,
      roundCode: round.roundCode,
      expectedColor: round.winningColor,
      expectedNumber: round.winningNumber,
    }).then((res) => {
      if (!cancelled) setVerification(res);
    });

    return () => {
      cancelled = true;
    };
  }, [round]);

  if (!round) return null;

  const copyValue = async (label: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(label);
      setTimeout(() => setCopiedKey(null), 1500);
    } catch {
      // Ignore clipboard errors
    }
  };

  const colorUi = round.winningColor ? COLOR_UI[round.winningColor] : null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 backdrop-blur-sm sm:items-center"
      onClick={onClose}
    >
      <div
        className="animate-slide-up w-full max-w-[480px] rounded-t-3xl border border-zinc-800 bg-zinc-900 p-5 text-zinc-100 shadow-2xl sm:rounded-3xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-400">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-base font-bold">Provably Fair Verification</h3>
              <p className="font-mono-num text-xs text-zinc-400">
                Round #{round.roundCode}
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="rounded-full p-2 text-zinc-400 hover:bg-zinc-800 hover:text-white"
            aria-label="Close modal"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Result Summary */}
        <div className="mb-4 flex items-center justify-between rounded-2xl border border-zinc-800 bg-zinc-950/80 p-3.5">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-zinc-400">
              Winning Outcome
            </p>
            <div className="mt-1 flex items-center gap-2">
              {colorUi && (
                <span className={`h-3.5 w-3.5 rounded-full ${colorUi.dotClass}`} />
              )}
              <span className="text-base font-bold">
                {round.winningColor} • Digit {round.winningNumber}
              </span>
            </div>
          </div>
          {verification && (
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                verification.outcomeMatches
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-rose-500/40 bg-rose-500/15 text-rose-300'
              }`}
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              {verification.outcomeMatches ? 'Verified Match' : 'Mismatch'}
            </span>
          )}
        </div>

        <div className="space-y-3 text-xs">
          {/* Server Seed Hash */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
            <div className="mb-1 flex items-center justify-between text-zinc-400">
              <span>Committed SHA-256 Seed Hash</span>
              <button
                onClick={() => copyValue('hash', round.serverSeedHash)}
                className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
              >
                <Copy className="h-3 w-3" />
                {copiedKey === 'hash' ? 'Copied' : 'Copy'}
              </button>
            </div>
            <p className="font-mono-num break-all text-[11px] text-zinc-200">
              {round.serverSeedHash}
            </p>
          </div>

          {/* Revealed Server Seed */}
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-3">
            <div className="mb-1 flex items-center justify-between text-zinc-400">
              <span>Revealed Server Seed</span>
              {round.serverSeed && (
                <button
                  onClick={() => copyValue('seed', round.serverSeed!)}
                  className="inline-flex items-center gap-1 text-emerald-400 hover:text-emerald-300"
                >
                  <Copy className="h-3 w-3" />
                  {copiedKey === 'seed' ? 'Copied' : 'Copy'}
                </button>
              )}
            </div>
            <p className="font-mono-num break-all text-[11px] text-zinc-200">
              {round.serverSeed ?? 'Hidden until round ends'}
            </p>
          </div>

          {/* Client-side HMAC Verification */}
          {verification && (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-950/20 p-3">
              <p className="mb-1 font-semibold text-emerald-300">
                Browser WebCrypto Audit
              </p>
              <p className="text-[11px] text-zinc-300">
                HMAC-SHA256(serverSeed, &quot;{round.roundCode}&quot;) first 8 hex
                chars{' '}
                <span className="font-mono-num text-white">
                  0x{verification.computedHmac.slice(0, 8)}
                </span>{' '}
                mod 10 ={' '}
                <span className="font-mono-num font-bold text-white">
                  {verification.computedNumber}
                </span>{' '}
                → <span className="font-bold">{verification.computedColor}</span>
              </p>
            </div>
          )}
        </div>

        <button
          onClick={onClose}
          className="mt-5 w-full rounded-xl bg-zinc-800 py-3 text-sm font-semibold text-white transition hover:bg-zinc-700"
        >
          Close
        </button>
      </div>
    </div>
  );
}
