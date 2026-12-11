import { Router } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import {
  MAX_BET_AMOUNT,
  MIN_BET_AMOUNT,
} from '../domain/gameRules.js';
import type { GameEngine } from '../engine/gameEngine.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  getLeaderboard,
  getRoundHistory,
  getUserBetsForRound,
  placeBet,
} from '../services/gameService.js';

const placeBetSchema = z.object({
  roundId: z.string().uuid('Invalid roundId'),
  color: z.enum(['GREEN', 'RED', 'VIOLET']),
  amount: z
    .number()
    .finite()
    .min(MIN_BET_AMOUNT, `Minimum bet is ₹${MIN_BET_AMOUNT}`)
    .max(MAX_BET_AMOUNT, `Maximum bet is ₹${MAX_BET_AMOUNT}`),
});

export function createGameRouter(
  engine: GameEngine,
  io: SocketIOServer,
): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/state', async (req: AuthenticatedRequest, res, next) => {
    try {
      const currentRound = engine.getCurrentRound();
      const [history, leaderboard, myBets] = await Promise.all([
        getRoundHistory(30),
        getLeaderboard(20),
        currentRound
          ? getUserBetsForRound(req.userId!, currentRound.id)
          : Promise.resolve([]),
      ]);

      res.json({
        currentRound,
        myBets,
        history,
        leaderboard,
      });
    } catch (err) {
      next(err);
    }
  });

  router.post('/bet', async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = placeBetSchema.parse({
        ...req.body,
        amount: Number(req.body?.amount),
      });

      const result = await placeBet(
        req.userId!,
        parsed.roundId,
        parsed.color,
        parsed.amount,
      );

      // Sync across any other open sessions for this user
      io.to(`user:${req.userId!}`).emit('wallet_update', {
        user: result.user,
      });

      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.get('/history', async (_req, res, next) => {
    try {
      const history = await getRoundHistory(30);
      res.json({ history });
    } catch (err) {
      next(err);
    }
  });

  router.get('/leaderboard', async (_req, res, next) => {
    try {
      const leaderboard = await getLeaderboard(20);
      res.json({ leaderboard });
    } catch (err) {
      next(err);
    }
  });

  return router;
}
