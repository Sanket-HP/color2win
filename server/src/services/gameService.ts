import {
  mapBetRow,
  mapLeaderboardRow,
  mapRoundRow,
  mapUserRow,
  type DbBetRow,
  type DbRoundRow,
  type DbUserRow,
} from '../db/mappers.js';
import { pool, withTransaction } from '../db/pool.js';
import {
  calculateRankTier,
  computeRoundOutcome,
  generateServerSeed,
  getMultiplier,
  hashServerSeed,
  LOCKOUT_SECONDS,
  MAX_BET_AMOUNT,
  MIN_BET_AMOUNT,
  ROUND_DURATION_SECONDS,
  roundCurrency,
} from '../domain/gameRules.js';
import { AppError } from '../errors.js';
import type {
  BetRecord,
  ColorChoice,
  LeaderboardEntry,
  PublicRound,
  UserProfile,
} from '../types.js';

const VALID_COLORS = new Set<ColorChoice>(['GREEN', 'RED', 'VIOLET']);

export async function generateNextRoundCode(
  date = new Date(),
): Promise<string> {
  // Format YYYYMMDD in IST (+05:30) or UTC consistently; using local/IST date string
  const istDate = new Date(date.getTime() + 5.5 * 60 * 60 * 1000);
  const y = istDate.getUTCFullYear();
  const m = String(istDate.getUTCMonth() + 1).padStart(2, '0');
  const d = String(istDate.getUTCDate()).padStart(2, '0');
  const prefix = `${y}${m}${d}`;

  const latest = await pool.query<{ round_code: string }>(
    `SELECT round_code
     FROM game_rounds
     WHERE round_code LIKE $1
     ORDER BY round_code DESC
     LIMIT 1`,
    [`${prefix}%`],
  );

  let nextSeq = 1;
  if (latest.rowCount && latest.rowCount > 0) {
    const tail = latest.rows[0].round_code.slice(prefix.length);
    const parsed = parseInt(tail, 10);
    if (Number.isFinite(parsed)) {
      nextSeq = parsed + 1;
    }
  }

  return `${prefix}${String(nextSeq).padStart(3, '0')}`;
}

export async function createNewRound(): Promise<PublicRound> {
  const now = new Date();
  const startsAt = now;
  const locksAt = new Date(
    now.getTime() + (ROUND_DURATION_SECONDS - LOCKOUT_SECONDS) * 1000,
  );
  const endsAt = new Date(now.getTime() + ROUND_DURATION_SECONDS * 1000);

  const serverSeed = generateServerSeed();
  const serverSeedHash = hashServerSeed(serverSeed);
  const roundCode = await generateNextRoundCode(now);

  const res = await pool.query<DbRoundRow>(
    `INSERT INTO game_rounds
       (round_code, status, server_seed, server_seed_hash, starts_at, locks_at, ends_at)
     VALUES
       ($1, 'OPEN', $2, $3, $4, $5, $6)
     RETURNING *`,
    [roundCode, serverSeed, serverSeedHash, startsAt, locksAt, endsAt],
  );

  return mapRoundRow(res.rows[0]);
}

export async function getActiveRound(): Promise<PublicRound | null> {
  const res = await pool.query<DbRoundRow>(
    `SELECT *
     FROM game_rounds
     WHERE status IN ('OPEN', 'LOCKED')
     ORDER BY created_at DESC
     LIMIT 1`,
  );

  if (!res.rowCount || res.rowCount === 0) return null;
  return mapRoundRow(res.rows[0]);
}

export async function lockRoundIfDue(roundId: string): Promise<PublicRound | null> {
  const res = await pool.query<DbRoundRow>(
    `UPDATE game_rounds
     SET status = 'LOCKED'
     WHERE id = $1 AND status = 'OPEN' AND NOW() >= locks_at
     RETURNING *`,
    [roundId],
  );
  if (!res.rowCount || res.rowCount === 0) return null;
  return mapRoundRow(res.rows[0]);
}

export async function placeBet(
  userId: string,
  roundId: string,
  color: ColorChoice,
  rawAmount: number,
): Promise<{ bet: BetRecord; user: UserProfile }> {
  if (!VALID_COLORS.has(color)) {
    throw new AppError(400, 'INVALID_COLOR', 'Color must be GREEN, RED, or VIOLET.');
  }

  const amount = roundCurrency(Number(rawAmount));
  if (
    !Number.isFinite(amount) ||
    amount < MIN_BET_AMOUNT ||
    amount > MAX_BET_AMOUNT
  ) {
    throw new AppError(
      400,
      'INVALID_BET_AMOUNT',
      `Bet amount must be between ₹${MIN_BET_AMOUNT} and ₹${MAX_BET_AMOUNT}.`,
    );
  }

  return withTransaction(async (client) => {
    // Share-lock the round row so concurrent bets succeed while settlement waits
    const roundRes = await client.query<DbRoundRow>(
      'SELECT * FROM game_rounds WHERE id = $1 FOR SHARE',
      [roundId],
    );

    if (!roundRes.rowCount || roundRes.rowCount === 0) {
      throw new AppError(404, 'ROUND_NOT_FOUND', 'Game round not found.');
    }

    const round = roundRes.rows[0];
    const nowMs = Date.now();
    if (round.status !== 'OPEN' || nowMs >= new Date(round.locks_at).getTime()) {
      throw new AppError(
        409,
        'ROUND_LOCKED',
        'Betting is closed for this round. Wait for the next round.',
      );
    }

    // Exclusively lock the user's wallet row
    const userRes = await client.query<DbUserRow>(
      'SELECT * FROM users WHERE id = $1 FOR UPDATE',
      [userId],
    );

    if (!userRes.rowCount || userRes.rowCount === 0) {
      throw new AppError(404, 'USER_NOT_FOUND', 'User account not found.');
    }

    const userRow = userRes.rows[0];
    const balanceBefore = Number(userRow.balance);

    if (amount > balanceBefore) {
      throw new AppError(
        400,
        'INSUFFICIENT_BALANCE',
        `Insufficient balance. Available: ₹${balanceBefore.toFixed(2)}.`,
      );
    }

    const multiplier = getMultiplier(userRow.rank_tier, color);
    const potentialPayout = roundCurrency(amount * multiplier);
    const balanceAfter = roundCurrency(balanceBefore - amount);
    const withdrawableAfter = roundCurrency(
      Math.min(Number(userRow.withdrawable_balance), balanceAfter),
    );

    const updatedUserRes = await client.query<DbUserRow>(
      `UPDATE users
       SET balance = $2, withdrawable_balance = $3, updated_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [userId, balanceAfter, withdrawableAfter],
    );

    const betRes = await client.query<DbBetRow>(
      `INSERT INTO bets
         (round_id, user_id, color, amount, rank_tier_at_bet, multiplier, potential_payout)
       VALUES
         ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        roundId,
        userId,
        color,
        amount,
        userRow.rank_tier,
        multiplier,
        potentialPayout,
      ],
    );

    const betRow = betRes.rows[0];

    await client.query(
      `INSERT INTO wallet_transactions
         (user_id, type, amount, direction, balance_before, balance_after, status, reference_id, description, metadata)
       VALUES
         ($1, 'BET_PLACED', $2, 'DEBIT', $3, $4, 'COMPLETED', $5, $6, $7)`,
      [
        userId,
        amount,
        balanceBefore,
        balanceAfter,
        betRow.id,
        `Bet ₹${amount} on ${color} (#${round.round_code})`,
        JSON.stringify({
          roundId,
          roundCode: round.round_code,
          color,
          multiplier,
          rankTier: userRow.rank_tier,
        }),
      ],
    );

    const mappedBet = mapBetRow(betRow);
    mappedBet.roundCode = round.round_code;

    return {
      bet: mappedBet,
      user: mapUserRow(updatedUserRes.rows[0]),
    };
  });
}

export interface SettlementSummary {
  round: PublicRound;
  userUpdates: Array<{
    user: UserProfile;
    bets: BetRecord[];
    totalPayout: number;
    wonRound: boolean;
  }>;
}

/**
 * Atomically settles a round: calculates outcome from serverSeed + roundCode,
 * settles all winning/losing bets, updates balances & immutable ledger, and
 * updates win streaks and rank tiers in a single ACID transaction.
 */
export async function settleRoundAtomic(
  roundId: string,
): Promise<SettlementSummary | null> {
  return withTransaction(async (client) => {
    const roundRes = await client.query<DbRoundRow>(
      'SELECT * FROM game_rounds WHERE id = $1 FOR UPDATE',
      [roundId],
    );

    if (!roundRes.rowCount || roundRes.rowCount === 0) {
      return null;
    }

    const round = roundRes.rows[0];
    if (round.status === 'SETTLED') {
      return null;
    }

    const { hmacDigest, winningNumber, winningColor } = computeRoundOutcome(
      round.server_seed,
      round.round_code,
    );

    const betsRes = await client.query<DbBetRow>(
      `SELECT *
       FROM bets
       WHERE round_id = $1 AND status = 'PENDING'
       ORDER BY user_id ASC, created_at ASC
       FOR UPDATE`,
      [roundId],
    );

    const betsByUser = new Map<string, DbBetRow[]>();
    for (const bet of betsRes.rows) {
      const list = betsByUser.get(bet.user_id) ?? [];
      list.push(bet);
      betsByUser.set(bet.user_id, list);
    }

    // Process users in deterministic sorted ID order to prevent deadlocks
    const sortedUserIds = Array.from(betsByUser.keys()).sort();
    const userUpdates: SettlementSummary['userUpdates'] = [];

    for (const userId of sortedUserIds) {
      const userBets = betsByUser.get(userId)!;
      const userRes = await client.query<DbUserRow>(
        'SELECT * FROM users WHERE id = $1 FOR UPDATE',
        [userId],
      );
      if (!userRes.rowCount || userRes.rowCount === 0) continue;

      const userRow = userRes.rows[0];
      let runningBalance = Number(userRow.balance);
      let runningWithdrawable = Number(userRow.withdrawable_balance);
      let runningTotalWon = Number(userRow.total_won);
      let totalRoundPayout = 0;
      let wonAnyBet = false;

      const settledBets: BetRecord[] = [];

      for (const bet of userBets) {
        const isWin = bet.color === winningColor;
        const payout = isWin ? Number(bet.potential_payout) : 0;

        const updatedBetRes = await client.query<DbBetRow>(
          `UPDATE bets
           SET status = $2, actual_payout = $3, settled_at = NOW()
           WHERE id = $1
           RETURNING *`,
          [bet.id, isWin ? 'WON' : 'LOST', payout],
        );
        const mappedBet = mapBetRow(updatedBetRes.rows[0]);
        mappedBet.roundCode = round.round_code;
        settledBets.push(mappedBet);

        if (isWin && payout > 0) {
          wonAnyBet = true;
          const balanceBefore = runningBalance;
          const balanceAfter = roundCurrency(balanceBefore + payout);
          runningBalance = balanceAfter;
          runningWithdrawable = roundCurrency(runningWithdrawable + payout);
          runningTotalWon = roundCurrency(runningTotalWon + payout);
          totalRoundPayout = roundCurrency(totalRoundPayout + payout);

          await client.query(
            `INSERT INTO wallet_transactions
               (user_id, type, amount, direction, balance_before, balance_after, status, reference_id, description, metadata)
             VALUES
               ($1, 'ROUND_WIN', $2, 'CREDIT', $3, $4, 'COMPLETED', $5, $6, $7)`,
            [
              userId,
              payout,
              balanceBefore,
              balanceAfter,
              bet.id,
              `Won ₹${payout.toFixed(2)} on ${bet.color} (${Number(bet.multiplier)}x ${bet.rank_tier_at_bet}) — #${round.round_code}`,
              JSON.stringify({
                roundId: round.id,
                roundCode: round.round_code,
                betId: bet.id,
                betAmount: Number(bet.amount),
                multiplier: Number(bet.multiplier),
                rankTier: bet.rank_tier_at_bet,
                color: bet.color,
              }),
            ],
          );
        }
      }

      const nextStreak = wonAnyBet ? Number(userRow.win_streak) + 1 : 0;
      const nextRankTier = calculateRankTier(nextStreak);

      const updatedUserRes = await client.query<DbUserRow>(
        `UPDATE users
         SET
           balance = $2,
           withdrawable_balance = $3,
           total_won = $4,
           win_streak = $5,
           rank_tier = $6,
           updated_at = NOW()
         WHERE id = $1
         RETURNING *`,
        [
          userId,
          runningBalance,
          runningWithdrawable,
          runningTotalWon,
          nextStreak,
          nextRankTier,
        ],
      );

      userUpdates.push({
        user: mapUserRow(updatedUserRes.rows[0]),
        bets: settledBets,
        totalPayout: totalRoundPayout,
        wonRound: wonAnyBet,
      });
    }

    const settledRoundRes = await client.query<DbRoundRow>(
      `UPDATE game_rounds
       SET
         status = 'SETTLED',
         hmac_digest = $2,
         winning_number = $3,
         winning_color = $4,
         settled_at = NOW()
       WHERE id = $1
       RETURNING *`,
      [roundId, hmacDigest, winningNumber, winningColor],
    );

    return {
      round: mapRoundRow(settledRoundRes.rows[0]),
      userUpdates,
    };
  });
}

export async function getRoundHistory(limit = 30): Promise<PublicRound[]> {
  const safeLimit = Math.min(100, Math.max(1, Math.floor(limit)));
  const res = await pool.query<DbRoundRow>(
    `SELECT *
     FROM game_rounds
     WHERE status = 'SETTLED'
     ORDER BY settled_at DESC
     LIMIT $1`,
    [safeLimit],
  );
  return res.rows.map((r) => mapRoundRow(r));
}

export async function getUserBetsForRound(
  userId: string,
  roundId: string,
): Promise<BetRecord[]> {
  const res = await pool.query<DbBetRow>(
    `SELECT b.*, gr.round_code
     FROM bets b
     JOIN game_rounds gr ON gr.id = b.round_id
     WHERE b.user_id = $1 AND b.round_id = $2
     ORDER BY b.created_at DESC`,
    [userId, roundId],
  );
  return res.rows.map(mapBetRow);
}

export async function getLeaderboard(limit = 20): Promise<LeaderboardEntry[]> {
  const safeLimit = Math.min(50, Math.max(1, Math.floor(limit)));
  const res = await pool.query<DbUserRow>(
    `SELECT *
     FROM users
     ORDER BY total_won DESC, win_streak DESC, created_at ASC
     LIMIT $1`,
    [safeLimit],
  );
  return res.rows.map(mapLeaderboardRow);
}
