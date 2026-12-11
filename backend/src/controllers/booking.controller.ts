import { NextFunction, Request, Response } from 'express';
import { UnauthorizedError } from '../lib/errors';
import { BookingService } from '../services/booking.service';
import { createBookingSchema } from '../validators/booking.validator';

export class BookingController {
  constructor(private readonly bookingService: BookingService) {}

  book = async (
    req: Request,
    res: Response,
    next: NextFunction,
  ): Promise<void> => {
    try {
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }
      const { tickets } = createBookingSchema.parse(req.body);
      const booking = await this.bookingService.bookTickets(
        req.user.id,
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
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }
      const bookings = await this.bookingService.getUserBookings(req.user.id);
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
      if (!req.user) {
        throw new UnauthorizedError('Authentication required');
      }
      const booking = await this.bookingService.cancelBooking(
        req.user.id,
        String(req.params.id),
      );
      res.status(200).json({ booking });
    } catch (error) {
      next(error);
    }
  };
}
