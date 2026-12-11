import { Booking, BookingStatus, PrismaClient } from '@prisma/client';
import {
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../lib/errors';
import { MAX_SQLITE_INT32 } from '../validators/booking.validator';
import { paiseToRupees } from '../validators/event.validator';

export interface BookingResponse {
  id: string;
  eventId: string;
  tickets: number;
  unitPrice: number;
  totalPrice: number;
  bookedAt: Date;
  status: BookingStatus;
  cancelledAt?: Date;
}

export interface BookingEventSummary {
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
}

export interface MyBookingResponse extends BookingResponse {
  event: BookingEventSummary;
  canCancel: boolean;
}

export function toBookingResponse(booking: Booking): BookingResponse {
  const response: BookingResponse = {
    id: booking.id,
    eventId: booking.eventId,
    tickets: booking.tickets,
    unitPrice: paiseToRupees(booking.unitPricePaise),
    totalPrice: paiseToRupees(booking.totalPricePaise),
    bookedAt: booking.bookedAt,
    status: booking.status,
  };

  if (booking.cancelledAt !== null) {
    response.cancelledAt = booking.cancelledAt;
  }

  return response;
}

export class BookingService {
  constructor(private readonly prisma: PrismaClient) {}

  async bookTickets(
    userId: string,
    eventId: string,
    tickets: number,
  ): Promise<BookingResponse> {
    const now = new Date();

    const created = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.event.updateMany({
        where: {
          id: eventId,
          dateTime: { gt: now },
          seatsAvailable: { gte: tickets },
        },
        data: {
          seatsAvailable: { decrement: tickets },
        },
      });

      if (updated.count === 0) {
        const event = await tx.event.findUnique({
          where: { id: eventId },
          select: { id: true, dateTime: true },
        });
        if (!event) {
          throw new NotFoundError('Event not found');
        }
        if (event.dateTime <= now) {
          throw new ConflictError(
            'Cannot book tickets for an event that has already started',
            'EVENT_STARTED',
          );
        }
        throw new ConflictError(
          'Insufficient seats available for this event',
          'INSUFFICIENT_SEATS',
        );
      }

      const event = await tx.event.findUniqueOrThrow({
        where: { id: eventId },
        select: { ticketPricePaise: true },
      });

      const unitPricePaise = event.ticketPricePaise;
      const totalPricePaise = unitPricePaise * tickets;

      if (
        !Number.isSafeInteger(totalPricePaise) ||
        totalPricePaise > MAX_SQLITE_INT32
      ) {
        throw new ValidationError(
          'Booking total exceeds maximum supported amount',
          'BOOKING_TOTAL_TOO_LARGE',
        );
      }

      return tx.booking.create({
        data: {
          userId,
          eventId,
          tickets,
          unitPricePaise,
          totalPricePaise,
          bookedAt: now,
          status: BookingStatus.confirmed,
        },
      });
    });

    return toBookingResponse(created);
  }

  async getUserBookings(userId: string): Promise<MyBookingResponse[]> {
    const now = new Date();
    const bookings = await this.prisma.booking.findMany({
      where: { userId },
      include: {
        event: {
          select: {
            eventCode: true,
            name: true,
            venue: true,
            category: true,
            dateTime: true,
          },
        },
      },
      orderBy: [{ bookedAt: 'desc' }, { id: 'asc' }],
    });

    return bookings.map((booking) => ({
      ...toBookingResponse(booking),
      event: booking.event,
      canCancel:
        booking.status === BookingStatus.confirmed &&
        booking.event.dateTime.getTime() > now.getTime(),
    }));
  }
}
