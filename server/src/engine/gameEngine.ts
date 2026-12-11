import type { Server as SocketIOServer } from 'socket.io';
import { mapRoundRow, type DbRoundRow } from '../db/mappers.js';
import { pool } from '../db/pool.js';
import {
  createNewRound,
  getActiveRound,
  getLeaderboard,
  lockRoundIfDue,
  settleRoundAtomic,
} from '../services/gameService.js';
import type { PublicRound } from '../types.js';

export class GameEngine {
  private io: SocketIOServer;
  private currentRound: PublicRound | null = null;
  private timer: NodeJS.Timeout | null = null;
  private ticking = false;

  constructor(io: SocketIOServer) {
    this.io = io;
  }

  async start(): Promise<void> {
    // Settle any overdue OPEN/LOCKED rounds from before a restart
    const overdueRes = await pool.query<DbRoundRow>(
      `SELECT *
       FROM game_rounds
       WHERE status IN ('OPEN', 'LOCKED') AND ends_at <= NOW()
       ORDER BY ends_at ASC`,
    );

    for (const stale of overdueRes.rows) {
      console.log(`[GameEngine] Settling overdue round #${stale.round_code}`);
      await settleRoundAtomic(stale.id);
    }

    // Resume an active round if one is still within its 60s window, else start fresh
    const existingActive = await getActiveRound();
    if (existingActive && new Date(existingActive.endsAt).getTime() > Date.now()) {
      this.currentRound = existingActive;
      console.log(
        `[GameEngine] Resumed round #${this.currentRound.roundCode} (${this.currentRound.remainingSeconds}s left)`,
      );
    } else {
      this.currentRound = await createNewRound();
      console.log(
        `[GameEngine] Started initial round #${this.currentRound.roundCode}`,
      );
    }

    this.timer = setInterval(() => {
      void this.tick();
    }, 1000);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  getCurrentRound(): PublicRound | null {
    if (!this.currentRound) return null;
    const nowMs = Date.now();
    const endsAtMs = new Date(this.currentRound.endsAt).getTime();
    const locksAtMs = new Date(this.currentRound.locksAt).getTime();
    return {
      ...this.currentRound,
      remainingSeconds: Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000)),
      isLocked: this.currentRound.status !== 'OPEN' || nowMs >= locksAtMs,
    };
  }

  private async tick(): Promise<void> {
    if (this.ticking || !this.currentRound) return;
    this.ticking = true;

    try {
      const nowMs = Date.now();
      const locksAtMs = new Date(this.currentRound.locksAt).getTime();
      const endsAtMs = new Date(this.currentRound.endsAt).getTime();

      // Transition OPEN -> LOCKED at T-15s
      if (this.currentRound.status === 'OPEN' && nowMs >= locksAtMs) {
        const locked = await lockRoundIfDue(this.currentRound.id);
        if (locked) {
          this.currentRound = locked;
          this.io.emit('round_locked', {
            roundId: locked.id,
            roundCode: locked.roundCode,
            remainingSeconds: locked.remainingSeconds,
          });
          console.log(`[GameEngine] Locked round #${locked.roundCode}`);
        }
      }

      // Transition -> SETTLED at T=0s and immediately start next round
      if (nowMs >= endsAtMs) {
        const settlement = await settleRoundAtomic(this.currentRound.id);
        if (settlement) {
          const { round, userUpdates } = settlement;
          console.log(
            `[GameEngine] Settled #${round.roundCode} -> ${round.winningColor} (${round.winningNumber})`,
          );

          // Broadcast round outcome to all clients
          this.io.emit('round_result', round);

          // Emit personalized balance/streak/bet updates to each participating player
          for (const update of userUpdates) {
            this.io.to(`user:${update.user.id}`).emit('user_settled', {
              roundId: round.id,
              roundCode: round.roundCode,
              winningColor: round.winningColor,
              winningNumber: round.winningNumber,
              user: update.user,
              bets: update.bets,
              totalPayout: update.totalPayout,
              wonRound: update.wonRound,
            });
          }

          // Broadcast updated live leaderboard
          const leaderboard = await getLeaderboard(20);
          this.io.emit('leaderboard_update', leaderboard);
        }

        // Start next 60-second round
        const nextRound = await createNewRound();
        this.currentRound = nextRound;
        this.io.emit('round_started', nextRound);
        console.log(`[GameEngine] Started round #${nextRound.roundCode}`);
      } else {
        // Sync countdown tick
        const remainingSeconds = Math.max(0, Math.ceil((endsAtMs - nowMs) / 1000));
        const isLocked =
          this.currentRound.status !== 'OPEN' || nowMs >= locksAtMs;
        this.io.emit('round_tick', {
          roundId: this.currentRound.id,
          roundCode: this.currentRound.roundCode,
          status: isLocked ? 'LOCKED' : 'OPEN',
          remainingSeconds,
          isLocked,
          serverTime: new Date(nowMs).toISOString(),
        });
      }
    } catch (error) {
      console.error('[GameEngine Tick Error]', error);
    } finally {
      this.ticking = false;
    }
  }
}

export async function refreshRoundSnapshot(
  roundId: string,
): Promise<PublicRound | null> {
  const res = await pool.query<DbRoundRow>(
    'SELECT * FROM game_rounds WHERE id = $1',
    [roundId],
  );
  if (!res.rowCount || res.rowCount === 0) return null;
  return mapRoundRow(res.rows[0]);
}
