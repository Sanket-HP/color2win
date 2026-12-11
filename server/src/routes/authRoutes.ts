import { Router } from 'express';
import { z } from 'zod';
import { AppError } from '../errors.js';
import { SlidingWindowLimiter } from '../middleware/rateLimit.js';
import { authenticateWithFirebaseIdToken } from '../services/authService.js';

export const authRouter = Router();

const FIFTEEN_MINUTES_MS = 15 * 60 * 1000;
const firebaseLoginLimiter = new SlidingWindowLimiter(FIFTEEN_MINUTES_MS, 25);

const firebaseLoginSchema = z.object({
  idToken: z.string().min(20, 'Valid Firebase ID token is required'),
});

authRouter.post('/firebase-login', async (req, res, next) => {
  try {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    const ipCheck = firebaseLoginLimiter.consume(clientIp);
    if (!ipCheck.allowed) {
      throw new AppError(
        429,
        'RATE_LIMITED',
        `Too many login attempts. Please try again in ${ipCheck.retryAfterSec}s.`,
      );
    }

    const { idToken } = firebaseLoginSchema.parse(req.body);
    const result = await authenticateWithFirebaseIdToken(idToken);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
