import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export interface JwtPayload {
  sub: string;
  mobileNumber: string;
}

export interface AuthenticatedRequest extends Request {
  userId?: string;
  mobileNumber?: string;
}

export function signAuthToken(payload: JwtPayload): string {
  return jwt.sign(payload, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn as jwt.SignOptions['expiresIn'],
  });
}

export function verifyAuthToken(token: string): JwtPayload {
  const decoded = jwt.verify(token, config.jwtSecret) as jwt.JwtPayload;
  if (!decoded?.sub || typeof decoded.sub !== 'string') {
    throw new Error('Invalid token subject');
  }
  return {
    sub: decoded.sub,
    mobileNumber: String(decoded.mobileNumber ?? ''),
  };
}

export function requireAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required' });
    return;
  }

  const token = header.slice(7).trim();
  try {
    const payload = verifyAuthToken(token);
    req.userId = payload.sub;
    req.mobileNumber = payload.mobileNumber;
    next();
  } catch {
    res.status(401).json({ error: 'Invalid or expired session token' });
  }
}
