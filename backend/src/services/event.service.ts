import { Event, Prisma, PrismaClient } from '@prisma/client';
import { ConflictError } from '../lib/errors';
import {
  CreateEventInput,
  paiseToRupees,
  rupeesToPaise,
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

export class EventService {
  constructor(private readonly prisma: PrismaClient) {}

  async createEvent(input: CreateEventInput): Promise<EventResponse> {
    const normalizedCode = input.eventCode.trim().toUpperCase();

    const existing = await this.prisma.event.findUnique({
      where: { eventCode: normalizedCode },
    });
    if (existing) {
      throw new ConflictError('An event with this eventCode already exists');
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
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictError('An event with this eventCode already exists');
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
}
