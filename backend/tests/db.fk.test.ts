import { Prisma } from '@prisma/client';
import bcrypt from 'bcrypt';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createPrisma } from '../src/lib/prisma';
import { resetDb } from './helpers/resetDb';

describe('0D — SQLite foreign-key Restrict enforcement', () => {
  const prisma = createPrisma();

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('rejects direct Prisma deletion of an event that has a booking (Restrict)', async () => {
    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await prisma.user.create({
      data: {
        name: 'FK User',
        email: 'fk-user@example.com',
        passwordHash,
        role: 'USER',
      },
    });

    const event = await prisma.event.create({
      data: {
        eventCode: 'FK-001',
        name: 'FK Protected Event',
        venue: 'Main Hall',
        category: 'concert',
        dateTime: new Date('2030-11-15T18:00:00.000+05:30'),
        ticketPricePaise: 50000,
        seatsAvailable: 100,
      },
    });

    const booking = await prisma.booking.create({
      data: {
        userId: user.id,
        eventId: event.id,
        tickets: 2,
        unitPricePaise: 50000,
        totalPricePaise: 100000,
        status: 'confirmed',
      },
    });

    let caughtError: unknown;
    try {
      await prisma.event.delete({ where: { id: event.id } });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
    expect((caughtError as Prisma.PrismaClientKnownRequestError).code).toBe(
      'P2003',
    );

    const remainingEvent = await prisma.event.findUnique({
      where: { id: event.id },
    });
    const remainingBooking = await prisma.booking.findUnique({
      where: { id: booking.id },
    });

    expect(remainingEvent).not.toBeNull();
    expect(remainingBooking).not.toBeNull();
  });
});
