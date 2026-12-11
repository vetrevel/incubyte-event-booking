import { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '../lib/errors';
import { BookingService } from '../services/booking.service';
import { createBookingSchema } from '../validators/booking.validator';

function requireAuthenticatedUserId(req: Request): string {
  if (!req.user) {
    throw new UnauthorizedError('Authentication required');
  }
  return req.user.id;
}

export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  book = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireAuthenticatedUserId(req);
      const { tickets } = createBookingSchema.parse(req.body);
      const booking = await this.bookingService.bookTickets(
        userId,
        String(req.params.id),
        tickets,
      );
      res.status(201).json({ booking });
    } catch (error) {
      next(error);
    }
  };

  listMine = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireAuthenticatedUserId(req);
      const bookings = await this.bookingService.getUserBookings(userId);
      res.status(200).json({ bookings });
    } catch (error) {
      next(error);
    }
  };

  cancel = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      const userId = requireAuthenticatedUserId(req);
      const booking = await this.bookingService.cancelBooking(
        userId,
        String(req.params.id),
      );
      res.status(200).json({ booking });
    } catch (error) {
      next(error);
    }
  };
}
