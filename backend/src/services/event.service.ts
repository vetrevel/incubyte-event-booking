import { Event, Prisma, PrismaClient } from '@prisma/client';
import { ConflictError, NotFoundError } from '../lib/errors';
import { MAX_SQLITE_INT32 } from '../validators/booking.validator';
import {
  CreateEventInput,
  paiseToRupees,
  rupeesToPaise,
  SearchEventsInput,
  UpdateEventInput,
} from '../validators/event.validator';

export interface EventResponse {
  id: string;
  eventCode: string;
  name: string;
  venue: string;
  category: string;
  dateTime: Date;
  ticketPrice: number;
  seatsAvailable: number;
  createdAt: Date;
  updatedAt: Date;
}

export function toEventResponse(event: Event): EventResponse {
  return {
    id: event.id,
    eventCode: event.eventCode,
    name: event.name,
    venue: event.venue,
    category: event.category,
    dateTime: event.dateTime,
    ticketPrice: paiseToRupees(event.ticketPricePaise),
    seatsAvailable: event.seatsAvailable,
    createdAt: event.createdAt,
    updatedAt: event.updatedAt,
  };
}

const EVENT_CODE_CONFLICT_MESSAGE =
  'An event with this eventCode already exists';
const EVENT_HAS_BOOKINGS_MESSAGE =
  'Cannot delete an event with existing booking history';

function isPrismaErrorCode(error: unknown, code: string): boolean {
  return (
    error instanceof Prisma.PrismaClientKnownRequestError && error.code === code
  );
}

function isForeignKeyViolation(error: unknown): boolean {
  return (
    isPrismaErrorCode(error, 'P2003') ||
    (error instanceof Error && /foreign key constraint/i.test(error.message))
  );
}

export class EventService {
  constructor(private readonly prisma: PrismaClient) {}

  async createEvent(input: CreateEventInput): Promise<EventResponse> {
    const normalizedCode = input.eventCode.trim().toUpperCase();

    const existing = await this.prisma.event.findUnique({
      where: { eventCode: normalizedCode },
    });
    if (existing) {
      throw new ConflictError(EVENT_CODE_CONFLICT_MESSAGE);
    }

    try {
      const created = await this.prisma.event.create({
        data: {
          eventCode: normalizedCode,
          name: input.name.trim(),
          venue: input.venue.trim(),
          category: input.category.trim().toLowerCase(),
          dateTime: new Date(input.dateTime),
          ticketPricePaise: rupeesToPaise(input.ticketPrice),
          seatsAvailable: input.seatsAvailable,
        },
      });

      return toEventResponse(created);
    } catch (error) {
      if (isPrismaErrorCode(error, 'P2002')) {
        throw new ConflictError(EVENT_CODE_CONFLICT_MESSAGE);
      }
      throw error;
    }
  }

  async listUpcomingEvents(): Promise<EventResponse[]> {
    const events = await this.prisma.event.findMany({
      where: {
        dateTime: { gt: new Date() },
      },
      orderBy: {
        dateTime: 'asc',
      },
    });

    return events.map(toEventResponse);
  }

  async searchEvents(filters: SearchEventsInput): Promise<EventResponse[]> {
    const dateTimeFilter: Prisma.DateTimeFilter = {
      gt: new Date(),
    };

    if (filters.startDate) {
      dateTimeFilter.gte = filters.startDate;
    }
    if (filters.endDate) {
      dateTimeFilter.lte = filters.endDate;
    }

    const priceFilter: Prisma.IntFilter = {};
    if (filters.minPrice !== undefined) {
      priceFilter.gte = rupeesToPaise(filters.minPrice);
    }
    if (filters.maxPrice !== undefined) {
      priceFilter.lte = rupeesToPaise(filters.maxPrice);
    }

    const where: Prisma.EventWhereInput = {
      dateTime: dateTimeFilter,
    };

    if (filters.category !== undefined) {
      where.category = filters.category;
    }
    if (filters.minPrice !== undefined || filters.maxPrice !== undefined) {
      where.ticketPricePaise = priceFilter;
    }

    const candidates = await this.prisma.event.findMany({
      where,
      orderBy: {
        dateTime: 'asc',
      },
    });

    // Apply name/venue matching in application code instead of SQLite LIKE so
    // literal `%`/`_` characters are not treated as SQL wildcards and Unicode
    // case-insensitive matching works beyond SQLite's ASCII-only LIKE folding.
    // Locale-independent case folding (toLowerCase) is intentional.
    const nameNeedle = filters.name?.toLowerCase();
    const venueNeedle = filters.venue?.toLowerCase();

    const matched = candidates.filter((event) => {
      if (
        nameNeedle !== undefined &&
        !event.name.toLowerCase().includes(nameNeedle)
      ) {
        return false;
      }
      if (
        venueNeedle !== undefined &&
        !event.venue.toLowerCase().includes(venueNeedle)
      ) {
        return false;
      }
      return true;
    });

    return matched.map(toEventResponse);
  }

  async updateEvent(
    id: string,
    input: UpdateEventInput,
  ): Promise<EventResponse> {
    const existing = await this.prisma.event.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    const normalizedCode = input.eventCode?.trim().toUpperCase();
    if (normalizedCode !== undefined && normalizedCode !== existing.eventCode) {
      const codeOwner = await this.prisma.event.findUnique({
        where: { eventCode: normalizedCode },
      });
      if (codeOwner && codeOwner.id !== existing.id) {
        throw new ConflictError(EVENT_CODE_CONFLICT_MESSAGE);
      }
    }

    const data: Prisma.EventUpdateInput = {};
    if (normalizedCode !== undefined) {
      data.eventCode = normalizedCode;
    }
    if (input.name !== undefined) {
      data.name = input.name.trim();
    }
    if (input.venue !== undefined) {
      data.venue = input.venue.trim();
    }
    if (input.category !== undefined) {
      data.category = input.category.trim().toLowerCase();
    }
    if (input.dateTime !== undefined) {
      data.dateTime = new Date(input.dateTime);
    }
    if (input.ticketPrice !== undefined) {
      data.ticketPricePaise = rupeesToPaise(input.ticketPrice);
    }

    try {
      const updated = await this.prisma.event.update({
        where: { id },
        data,
      });

      return toEventResponse(updated);
    } catch (error) {
      if (isPrismaErrorCode(error, 'P2002')) {
        throw new ConflictError(EVENT_CODE_CONFLICT_MESSAGE);
      }
      if (isPrismaErrorCode(error, 'P2025')) {
        throw new NotFoundError('Event not found');
      }
      throw error;
    }
  }

  async addSeats(id: string, seats: number): Promise<EventResponse> {
    const updatedEvent = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.event.updateMany({
        where: {
          id,
          seatsAvailable: { lte: MAX_SQLITE_INT32 - seats },
        },
        data: {
          seatsAvailable: { increment: seats },
        },
      });

      if (updated.count === 0) {
        const existing = await tx.event.findUnique({
          where: { id },
          select: { id: true },
        });
        if (!existing) {
          throw new NotFoundError('Event not found');
        }
        throw new ConflictError(
          'Adding seats would exceed maximum supported seat capacity',
          'SEATS_LIMIT_EXCEEDED',
        );
      }

      return tx.event.findUniqueOrThrow({ where: { id } });
    });

    return toEventResponse(updatedEvent);
  }

  async deleteEvent(id: string): Promise<void> {
    const existing = await this.prisma.event.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundError('Event not found');
    }

    const existingBooking = await this.prisma.booking.findFirst({
      where: { eventId: id },
      select: { id: true },
    });
    if (existingBooking) {
      throw new ConflictError(EVENT_HAS_BOOKINGS_MESSAGE, 'EVENT_HAS_BOOKINGS');
    }

    try {
      await this.prisma.event.delete({ where: { id } });
    } catch (error) {
      if (isPrismaErrorCode(error, 'P2025')) {
        throw new NotFoundError('Event not found');
      }
      if (isForeignKeyViolation(error)) {
        throw new ConflictError(EVENT_HAS_BOOKINGS_MESSAGE, 'EVENT_HAS_BOOKINGS');
      }
      throw error;
    }
  }
}
