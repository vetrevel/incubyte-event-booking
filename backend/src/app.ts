import { PrismaClient } from '@prisma/client';
import cors from 'cors';
import express, { Express, NextFunction, Request, Response } from 'express';
import { getAuthConfig } from './config/env';
import { AuthController } from './controllers/auth.controller';
import { BookingController } from './controllers/booking.controller';
import { EventController } from './controllers/event.controller';
import { NotFoundError } from './lib/errors';
import { createPrisma } from './lib/prisma';
import { errorHandler } from './middleware/error.middleware';
import { createAuthRouter } from './routes/auth.routes';
import { createBookingRouter } from './routes/booking.routes';
import { createEventRouter } from './routes/event.routes';
import { AuthService } from './services/auth.service';
import { BookingService } from './services/booking.service';
import { EventService } from './services/event.service';

export function createApp(prismaClient?: PrismaClient): Express {
  getAuthConfig();

  const prisma = prismaClient ?? createPrisma();
  const authService = new AuthService(prisma);
  const authController = new AuthController(authService);
  const eventService = new EventService(prisma);
  const eventController = new EventController(eventService);
  const bookingService = new BookingService(prisma);
  const bookingController = new BookingController(bookingService);

  const app = express();

  app.use(cors());
  app.use(express.json());

  app.get('/api/health', (_req: Request, res: Response) => {
    res.status(200).json({ status: 'ok' });
  });

  app.use('/api/auth', createAuthRouter(authController));
  app.use('/api/events', createEventRouter(eventController, bookingController));
  app.use('/api/bookings', createBookingRouter(bookingController));

  app.use('/api', (req: Request, _res: Response, next: NextFunction) => {
    next(new NotFoundError(`Route ${req.method} ${req.originalUrl} not found`));
  });

  app.use(errorHandler);

  return app;
}
