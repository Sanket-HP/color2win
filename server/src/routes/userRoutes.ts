import { Router } from 'express';
import { z } from 'zod';
import { requireAuth, type AuthenticatedRequest } from '../middleware/auth.js';
import {
  getUserProfile,
  updateUserPreferences,
} from '../services/authService.js';

export const userRouter = Router();

userRouter.use(requireAuth);

userRouter.get('/me', async (req: AuthenticatedRequest, res, next) => {
  try {
    const user = await getUserProfile(req.userId!);
    res.json({ user });
  } catch (err) {
    next(err);
  }
});

const preferencesSchema = z.object({
  soundEnabled: z.boolean().optional(),
  animationsEnabled: z.boolean().optional(),
});

userRouter.patch(
  '/preferences',
  async (req: AuthenticatedRequest, res, next) => {
    try {
      const prefs = preferencesSchema.parse(req.body);
      const user = await updateUserPreferences(req.userId!, prefs);
      res.json({ user });
    } catch (err) {
      next(err);
    }
  },
);
