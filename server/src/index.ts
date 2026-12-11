import http from 'node:http';
import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { Server as SocketIOServer } from 'socket.io';
import { ZodError } from 'zod';
import { config } from './config.js';
import { runMigrations } from './db/migrate.js';
import { pool } from './db/pool.js';
import { GameEngine } from './engine/gameEngine.js';
import { AppError } from './errors.js';
import { verifyAuthToken } from './middleware/auth.js';
import { authRouter } from './routes/authRoutes.js';
import { createGameRouter } from './routes/gameRoutes.js';
import { userRouter } from './routes/userRoutes.js';
import { createWalletRouter } from './routes/walletRoutes.js';

async function bootstrap(): Promise<void> {
  await runMigrations();

  const app = express();
  app.set('trust proxy', 1);
  const httpServer = http.createServer(app);

  const corsOrigin: cors.CorsOptions['origin'] = (origin, callback) => {
    if (
      !origin ||
      config.clientOrigins.includes('*') ||
      config.clientOrigins.includes(origin.replace(/\/+$/, ''))
    ) {
      callback(null, true);
      return;
    }
    callback(new Error(`Origin ${origin} not allowed by CORS`));
  };

  const io = new SocketIOServer(httpServer, {
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
      credentials: true,
    },
  });

  io.use((socket, next) => {
    const token = socket.handshake.auth?.token;
    if (!token || typeof token !== 'string') {
      return next(new Error('Unauthorized'));
    }
    try {
      const payload = verifyAuthToken(token);
      socket.data.userId = payload.sub;
      return next();
    } catch {
      return next(new Error('Invalid token'));
    }
  });

  const gameEngine = new GameEngine(io);

  io.on('connection', (socket) => {
    const userId = socket.data.userId as string | undefined;
    if (userId) {
      void socket.join(`user:${userId}`);
    }

    const currentRound = gameEngine.getCurrentRound();
    if (currentRound) {
      socket.emit('round_started', currentRound);
    }
  });

  app.use(helmet());
  app.use(
    cors({
      origin: corsOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '64kb' }));

  app.get('/health', (_req, res) => {
    res.json({
      status: 'ok',
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'color2win-api',
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/user', userRouter);
  app.use('/api/game', createGameRouter(gameEngine, io));
  app.use('/api/wallet', createWalletRouter(io));

  // Centralized error handler
  app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof AppError) {
      res.status(err.statusCode).json({
        error: err.message,
        code: err.code,
      });
      return;
    }

    if (err instanceof ZodError) {
      const firstIssue = err.issues[0];
      res.status(400).json({
        error: firstIssue?.message ?? 'Invalid request payload',
        code: 'VALIDATION_ERROR',
      });
      return;
    }

    console.error('[Unhandled Server Error]', err);
    res.status(500).json({
      error: 'Internal server error',
      code: 'INTERNAL_ERROR',
    });
  });

  await gameEngine.start();

  httpServer.listen(config.port, '0.0.0.0', () => {
    console.log(
      `[Color2Win API] Listening on http://0.0.0.0:${config.port} (${config.nodeEnv})`,
    );
  });

  const shutdown = async (signal: string) => {
    console.log(`[Color2Win API] Received ${signal}, shutting down...`);
    gameEngine.stop();
    io.close();
    httpServer.close();
    await pool.end();
    process.exit(0);
  };

  process.on('SIGINT', () => void shutdown('SIGINT'));
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
}

bootstrap().catch((err) => {
  console.error('[Color2Win API] Fatal startup error:', err);
  process.exit(1);
});
