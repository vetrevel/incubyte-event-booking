import { Router } from 'express';
import { BookingController } from '../controllers/booking.controller';
import { EventController } from '../controllers/event.controller';
import { authenticate } from '../middleware/auth.middleware';
import { requireAdmin } from '../middleware/role.middleware';

export function createEventRouter(
  eventController: EventController,
  bookingController: BookingController,
): Router {
  const router = Router();

  router.use(authenticate);
  router.get('/', eventController.list);
  router.get('/search', eventController.search);
  router.post('/', requireAdmin, eventController.create);
  router.post('/:id/book', bookingController.book);
  router.post('/:id/add-seats', requireAdmin, eventController.addSeats);
  router.put('/:id', requireAdmin, eventController.update);
  router.delete('/:id', requireAdmin, eventController.remove);

  return router;
}
