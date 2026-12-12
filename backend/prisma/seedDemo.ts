import { BookingStatus, PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcrypt';
import { createPrisma } from '../src/lib/prisma';
import { BCRYPT_SALT_ROUNDS } from '../src/services/auth.service';

export const DEMO_USER_EMAIL = 'demo.user@example.com';
export const DEMO_USER_PASSWORD = 'DemoUser123!';
export const DEMO_USER_NAME = 'Demo Customer';

export interface DemoEventSpec {
  eventCode: string;
  name: string;
  venue: string;
  category: 'concert' | 'conference' | 'sports' | 'theatre';
  daysAhead: number;
  ticketPricePaise: number;
  startingCapacity: number;
}

export interface DemoBookingSpec {
  eventCode: string;
  tickets: number;
}

const MS_PER_DAY = 24 * 60 * 60 * 1000;

export const DEMO_EVENT_SPECS: readonly DemoEventSpec[] = [
  {
    eventCode: 'DEMO-CON-01',
    name: 'Midnight Indie Live',
    venue: 'Phoenix Arena, Bengaluru',
    category: 'concert',
    daysAhead: 3,
    ticketPricePaise: 149900,
    startingCapacity: 120,
  },
  {
    eventCode: 'DEMO-CON-02',
    name: 'Acoustic Sunset Sessions',
    venue: 'Mehboob Studio, Mumbai',
    category: 'concert',
    daysAhead: 5,
    ticketPricePaise: 79950,
    startingCapacity: 0,
  },
  {
    eventCode: 'DEMO-CONF-01',
    name: 'Open Source Builders Meetup',
    venue: 'T-Hub Auditorium, Hyderabad',
    category: 'conference',
    daysAhead: 7,
    ticketPricePaise: 0,
    startingCapacity: 200,
  },
  {
    eventCode: 'DEMO-CONF-02',
    name: 'Cloud Architecture Summit',
    venue: 'KTPO Center, Bengaluru',
    category: 'conference',
    daysAhead: 10,
    ticketPricePaise: 249900,
    startingCapacity: 4,
  },
  {
    eventCode: 'DEMO-SPO-01',
    name: 'Premier Badminton Finals',
    venue: 'Indira Gandhi Indoor Stadium, Delhi',
    category: 'sports',
    daysAhead: 14,
    ticketPricePaise: 49900,
    startingCapacity: 150,
  },
  {
    eventCode: 'DEMO-THE-01',
    name: 'The Glass Stage',
    venue: 'Prithvi Theatre, Mumbai',
    category: 'theatre',
    daysAhead: 20,
    ticketPricePaise: 65000,
    startingCapacity: 40,
  },
  {
    eventCode: 'DEMO-THE-02',
    name: 'Monsoon Chronicles',
    venue: 'Ranga Shankara, Bengaluru',
    category: 'theatre',
    daysAhead: 25,
    ticketPricePaise: 35000,
    startingCapacity: 60,
  },
];

export const DEMO_BOOKING_SPECS: readonly DemoBookingSpec[] = [
  { eventCode: 'DEMO-CON-01', tickets: 2 },
  { eventCode: 'DEMO-THE-01', tickets: 3 },
];

export async function seedDemo(prisma: PrismaClient): Promise<void> {
  if (process.env.NODE_ENV?.trim().toLowerCase() === 'production') {
    throw new Error(
      'Refusing to run demo seed when NODE_ENV is production.',
    );
  }

  const nowMs = Date.now();
  const demoPasswordHash = await bcrypt.hash(
    DEMO_USER_PASSWORD,
    BCRYPT_SALT_ROUNDS,
  );

  await prisma.$transaction(async (tx) => {
    const demoUser = await tx.user.upsert({
      where: { email: DEMO_USER_EMAIL },
      update: {
        name: DEMO_USER_NAME,
      },
      create: {
        name: DEMO_USER_NAME,
        email: DEMO_USER_EMAIL,
        passwordHash: demoPasswordHash,
        role: Role.USER,
      },
    });

    const eventsByCode = new Map<string, { id: string; ticketPricePaise: number }>();

    for (const spec of DEMO_EVENT_SPECS) {
      const targetDateTime = new Date(nowMs + spec.daysAhead * MS_PER_DAY);
      const event = await tx.event.upsert({
        where: { eventCode: spec.eventCode },
        update: {
          name: spec.name,
          venue: spec.venue,
          category: spec.category,
          dateTime: targetDateTime,
          ticketPricePaise: spec.ticketPricePaise,
        },
        create: {
          eventCode: spec.eventCode,
          name: spec.name,
          venue: spec.venue,
          category: spec.category,
          dateTime: targetDateTime,
          ticketPricePaise: spec.ticketPricePaise,
          seatsAvailable: spec.startingCapacity,
        },
      });
      eventsByCode.set(spec.eventCode, {
        id: event.id,
        ticketPricePaise: event.ticketPricePaise,
      });
    }

    for (const bookingSpec of DEMO_BOOKING_SPECS) {
      const eventInfo = eventsByCode.get(bookingSpec.eventCode);
      if (!eventInfo) {
        continue;
      }

      const existingBooking = await tx.booking.findFirst({
        where: {
          userId: demoUser.id,
          eventId: eventInfo.id,
        },
      });
      if (existingBooking) {
        continue;
      }

      const updated = await tx.event.updateMany({
        where: {
          id: eventInfo.id,
          seatsAvailable: { gte: bookingSpec.tickets },
        },
        data: {
          seatsAvailable: { decrement: bookingSpec.tickets },
        },
      });

      if (updated.count === 1) {
        await tx.booking.create({
          data: {
            userId: demoUser.id,
            eventId: eventInfo.id,
            tickets: bookingSpec.tickets,
            unitPricePaise: eventInfo.ticketPricePaise,
            totalPricePaise: eventInfo.ticketPricePaise * bookingSpec.tickets,
            status: BookingStatus.confirmed,
          },
        });
      }
    }
  });
}

async function runCli(): Promise<void> {
  await import('dotenv/config');

  if (process.env.NODE_ENV?.trim().toLowerCase() === 'production') {
    throw new Error(
      'Refusing to run demo seed when NODE_ENV is production.',
    );
  }

  if (
    process.env.NODE_ENV !== 'test' &&
    process.env.DATABASE_URL?.toLowerCase().includes('test.db')
  ) {
    throw new Error('Demo seed must not target the test database outside test mode.');
  }

  const prisma = createPrisma();
  try {
    await seedDemo(prisma);
    console.log('Demo seed completed.');
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  runCli().catch((error: unknown) => {
    const safeMessage =
      error instanceof Error ? error.message : 'Demo seed failed';
    console.error('[DemoSeedError]', safeMessage);
    process.exit(1);
  });
}
