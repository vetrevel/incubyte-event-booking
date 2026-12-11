import { Router } from 'express';
import { BookingController } from '../controllers/booking.controller';
import { authenticate } from '../middleware/auth.middleware';

export function createBookingRouter(bookingController: BookingController): Router {
  const router = Router();

  router.use(authenticate);
  router.get('/me', bookingController.listMine);

  return router;
}
