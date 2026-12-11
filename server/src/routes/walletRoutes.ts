import { Router } from 'express';
import type { Server as SocketIOServer } from 'socket.io';
import { z } from 'zod';
import {
  MAX_DEPOSIT_AMOUNT,
  MIN_DEPOSIT_AMOUNT,
  MIN_WITHDRAWAL_AMOUNT,
} from '../domain/gameRules.js';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import { getUserProfile } from '../services/authService.js';
import {
  depositToWallet,
  getWalletTransactions,
  withdrawFromWallet,
} from '../services/walletService.js';

const depositSchema = z.object({
  amount: z
    .number()
    .finite()
    .min(MIN_DEPOSIT_AMOUNT, `Minimum deposit is ₹${MIN_DEPOSIT_AMOUNT}`)
    .max(
      MAX_DEPOSIT_AMOUNT,
      `Maximum deposit is ₹${MAX_DEPOSIT_AMOUNT.toLocaleString('en-IN')}`,
    ),
  paymentChannel: z.string().min(2).max(40).optional(),
});

const withdrawSchema = z.object({
  amount: z
    .number()
    .finite()
    .min(MIN_WITHDRAWAL_AMOUNT, `Minimum withdrawal is ₹${MIN_WITHDRAWAL_AMOUNT}`),
  upiId: z
    .string()
    .trim()
    .regex(
      /^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/,
      'Enter a valid UPI ID (e.g. name@upi)',
    ),
});

export function createWalletRouter(io: SocketIOServer): Router {
  const router = Router();
  router.use(requireAuth);

  router.get('/', async (req: AuthenticatedRequest, res, next) => {
    try {
      const limit = Number(req.query.limit ?? 50);
      const offset = Number(req.query.offset ?? 0);
      const [user, transactions] = await Promise.all([
        getUserProfile(req.userId!),
        getWalletTransactions(req.userId!, limit, offset),
      ]);
      res.json({ user, transactions });
    } catch (err) {
      next(err);
    }
  });

  router.post('/deposit', async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = depositSchema.parse({
        ...req.body,
        amount: Number(req.body?.amount),
      });
      const result = await depositToWallet(
        req.userId!,
        parsed.amount,
        parsed.paymentChannel ?? 'UPI_INSTANT',
      );
      io.to(`user:${req.userId!}`).emit('wallet_update', {
        user: result.user,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  router.post('/withdraw', async (req: AuthenticatedRequest, res, next) => {
    try {
      const parsed = withdrawSchema.parse({
        ...req.body,
        amount: Number(req.body?.amount),
      });
      const result = await withdrawFromWallet(
        req.userId!,
        parsed.amount,
        parsed.upiId,
      );
      io.to(`user:${req.userId!}`).emit('wallet_update', {
        user: result.user,
      });
      res.status(201).json(result);
    } catch (err) {
      next(err);
    }
  });

  return router;
}
