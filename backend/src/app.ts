import { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express, { Express, Request, Response } from 'express';
import { getAuthConfig } from './config/env';
import { AuthController } from './controllers/auth.controller';
import { createPrisma } from './lib/prisma';
import { errorHandler } from './middleware/error.middleware';
import { createAuthRouter } from './routes/auth.routes';
import { AuthService } from './services/auth.service';

export function createApp(prismaClient?: PrismaClient): Express {
  getAuthConfig();

  const prisma = prismaClient ?? createPrisma();
  const authService = new AuthService(prisma);
  const authController = new AuthController(authService);

  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(authController));

  app.use(errorHandler);

  return app;
}
