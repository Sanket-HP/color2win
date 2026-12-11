import { Router } from 'express';
import { z } from 'zod';
import { sendOtp, verifyOtpAndAuthenticate } from '../services/authService.js';

export const authRouter = Router();

const sendOtpSchema = z.object({
  mobileNumber: z.string().min(10).max(20),
});

const verifyOtpSchema = z.object({
  mobileNumber: z.string().min(10).max(20),
  otp: z.string().regex(/^\d{6}$/, 'OTP must be 6 digits'),
});

authRouter.post('/send-otp', async (req, res, next) => {
  try {
    const { mobileNumber } = sendOtpSchema.parse(req.body);
    const result = await sendOtp(mobileNumber);
    res.json(result);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/verify-otp', async (req, res, next) => {
  try {
    const { mobileNumber, otp } = verifyOtpSchema.parse(req.body);
    const result = await verifyOtpAndAuthenticate(mobileNumber, otp);
    res.json(result);
  } catch (err) {
    next(err);
  }
});
