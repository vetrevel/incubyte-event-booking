import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';

describe('Feature c — GET /api/events/search', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  let userToken = '';

  beforeEach(async () => {
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await prisma.user.create({
      data: {
        name: 'Search User',
        email: 'search-user@example.com',
        passwordHash,
        role: 'USER',
      },
    });
    userToken = signAuthToken({ id: user.id, email: user.email, role: 'USER' });

    await prisma.event.createMany({
      data: [
        {
          eventCode: 'PAST-ROCK',
          name: 'Past Rock Show',
          venue: 'Grand Arena',
          category: 'concert',
          dateTime: new Date('2020-01-15T18:00:00.000+05:30'),
          ticketPricePaise: 50000,
          seatsAvailable: 50,
        },
        {
          eventCode: 'IST-START',
          name: 'Midnight Rock Opening',
          venue: 'Grand Arena Mumbai',
          category: 'concert',
          dateTime: new Date('2030-06-15T00:00:00.000+05:30'),
          ticketPricePaise: 50000,
          seatsAvailable: 100,
        },
        {
          eventCode: 'IST-END',
          name: 'Late Night Rock Finale',
          venue: 'Grand Arena Mumbai',
          category: 'concert',
          dateTime: new Date('2030-06-15T23:59:59.000+05:30'),
          ticketPricePaise: 100000,
          seatsAvailable: 80,
        },
        {
          eventCode: 'IST-END-MS',
          name: 'Last Millisecond Rock Finale',
          venue: 'Grand Arena Mumbai',
          category: 'concert',
          dateTime: new Date('2030-06-15T23:59:59.999+05:30'),
          ticketPricePaise: 100000,
          seatsAvailable: 80,
        },
        {
          eventCode: 'IST-NEXT-00',
          name: 'Next Day Rock Encore',
          venue: 'Grand Arena Mumbai',
          category: 'concert',
          dateTime: new Date('2030-06-16T00:00:00.000+05:30'),
          ticketPricePaise: 75000,
          seatsAvailable: 60,
        },
        {
          eventCode: 'IST-NEXT-01',
          name: 'Next Day Second Later',
          venue: 'Grand Arena Mumbai',
          category: 'concert',
          dateTime: new Date('2030-06-16T00:00:01.000+05:30'),
          ticketPricePaise: 75000,
          seatsAvailable: 60,
        },
        {
          eventCode: 'CONF-01',
          name: 'TypeScript Summit',
          venue: 'Bengaluru Convention Center',
          category: 'conference',
          dateTime: new Date('2030-07-10T10:00:00.000+05:30'),
          ticketPricePaise: 149950,
          seatsAvailable: 200,
        },
        {
          eventCode: 'CONCERT-SUB',
          name: 'Jazz Evening',
          venue: 'Blue Note Club',
          category: 'concert-vip',
          dateTime: new Date('2030-08-01T20:00:00.000+05:30'),
          ticketPricePaise: 25000,
          seatsAvailable: 40,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app).get('/api/events/search');
    expect(res.status).toBe(401);
  });

  it('filters by case-insensitive partial name and venue', async () => {
    const res = await request(app)
      .get('/api/events/search')
      .query({ name: 'typescript', venue: 'CONVENTION' })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'CONF-01',
    ]);
  });

  it('filters by case-insensitive exact category match (not partial)', async () => {
    const res = await request(app)
      .get('/api/events/search')
      .query({ category: '  CONCERT  ' })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    const codes = res.body.events.map((e: { eventCode: string }) => e.eventCode);
    expect(codes).not.toContain('CONCERT-SUB');
    expect(codes).toEqual([
      'IST-START',
      'IST-END',
      'IST-END-MS',
      'IST-NEXT-00',
      'IST-NEXT-01',
    ]);
  });

  it('handles Asia/Kolkata date-only boundaries (00:00:00.000 IST, 23:59:59.999 IST, and next day)', async () => {
    const res = await request(app)
      .get('/api/events/search')
      .query({ startDate: '2030-06-15', endDate: '2030-06-15' })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'IST-START',
      'IST-END',
      'IST-END-MS',
    ]);
  });

  it('supports full ISO timestamps for startDate and endDate', async () => {
    const res = await request(app)
      .get('/api/events/search')
      .query({
        startDate: '2030-06-16T00:00:00+05:30',
        endDate: '2030-06-16T00:00:00+05:30',
      })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'IST-NEXT-00',
    ]);
  });

  it('returns only upcoming events even when startDate is in the past', async () => {
    const res = await request(app)
      .get('/api/events/search')
      .query({ startDate: '2019-01-01', name: 'Rock' })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    const codes = res.body.events.map((e: { eventCode: string }) => e.eventCode);
    expect(codes).not.toContain('PAST-ROCK');
    expect(codes).toEqual(['IST-START', 'IST-END', 'IST-END-MS', 'IST-NEXT-00']);
  });

  it('filters inclusively by minPrice and maxPrice in rupees and combines filters with AND', async () => {
    const res = await request(app)
      .get('/api/events/search')
      .query({
        category: 'concert',
        minPrice: '500',
        maxPrice: '750',
      })
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'IST-START',
      'IST-NEXT-00',
      'IST-NEXT-01',
    ]);
    expect(res.body.events[0].ticketPrice).toBe(500);
    expect(res.body.events[0]).not.toHaveProperty('ticketPricePaise');
  });

  it('returns 400 when minPrice > maxPrice, startDate > endDate, or filter values are invalid', async () => {
    const badPriceRange = await request(app)
      .get('/api/events/search')
      .query({ minPrice: '500', maxPrice: '100' })
      .set('Authorization', `Bearer ${userToken}`);
    expect(badPriceRange.status).toBe(400);
    expect(badPriceRange.body.error.code).toBe('VALIDATION_ERROR');

    const badDateRange = await request(app)
      .get('/api/events/search')
      .query({ startDate: '2030-06-20', endDate: '2030-06-15' })
      .set('Authorization', `Bearer ${userToken}`);
    expect(badDateRange.status).toBe(400);
    expect(badDateRange.body.error.code).toBe('VALIDATION_ERROR');

    const invalidPrice = await request(app)
      .get('/api/events/search')
      .query({ minPrice: '-5' })
      .set('Authorization', `Bearer ${userToken}`);
    expect(invalidPrice.status).toBe(400);
    expect(invalidPrice.body.error.code).toBe('VALIDATION_ERROR');

    const invalidCalendarDate = await request(app)
      .get('/api/events/search')
      .query({ startDate: '2030-02-30' })
      .set('Authorization', `Bearer ${userToken}`);
    expect(invalidCalendarDate.status).toBe(400);
    expect(invalidCalendarDate.body.error.code).toBe('VALIDATION_ERROR');

    const invalidDateNoTz = await request(app)
      .get('/api/events/search')
      .query({ startDate: '2030-06-15T10:00:00' })
      .set('Authorization', `Bearer ${userToken}`);
    expect(invalidDateNoTz.status).toBe(400);
    expect(invalidDateNoTz.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('Step C.1 — Search literal wildcard and Unicode matching', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);
  let userToken = '';

  beforeEach(async () => {
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await prisma.user.create({
      data: {
        name: 'Wildcard Search User',
        email: 'wildcard-user@example.com',
        passwordHash,
        role: 'USER',
      },
    });
    userToken = signAuthToken({ id: user.id, email: user.email, role: 'USER' });

    await prisma.event.createMany({
      data: [
        {
          eventCode: 'PCT-01',
          name: '50% Off Night',
          venue: 'Main Hall',
          category: 'concert',
          dateTime: new Date('2030-09-01T19:00:00.000+05:30'),
          ticketPricePaise: 50000,
          seatsAvailable: 50,
        },
        {
          eventCode: 'UND-01',
          name: 'Show_Case',
          venue: 'Studio One',
          category: 'theatre',
          dateTime: new Date('2030-09-02T19:00:00.000+05:30'),
          ticketPricePaise: 50000,
          seatsAvailable: 50,
        },
        {
          eventCode: 'CAFE-01',
          name: 'CAFÉ Night',
          venue: 'Bistro Lounge',
          category: 'concert',
          dateTime: new Date('2030-09-03T19:00:00.000+05:30'),
          ticketPricePaise: 50000,
          seatsAvailable: 50,
        },
        {
          eventCode: 'DECOY-PCT-VENUE',
          name: '100 Percent Gala',
          venue: '50% Club',
          category: 'concert',
          dateTime: new Date('2030-09-04T19:00:00.000+05:30'),
          ticketPricePaise: 50000,
          seatsAvailable: 50,
        },
        {
          eventCode: 'DECOY-UND-VENUE',
          name: 'Show Case',
          venue: 'Show_Room',
          category: 'theatre',
          dateTime: new Date('2030-09-05T19:00:00.000+05:30'),
          ticketPricePaise: 50000,
          seatsAvailable: 50,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  it('treats % as a literal character in name and venue searches', async () => {
    const byName = await request(app)
      .get('/api/events/search')
      .query({ name: '%' })
      .set('Authorization', `Bearer ${userToken}`);
    expect(byName.status).toBe(200);
    expect(byName.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'PCT-01',
    ]);

    const byVenue = await request(app)
      .get('/api/events/search')
      .query({ venue: '%' })
      .set('Authorization', `Bearer ${userToken}`);
    expect(byVenue.status).toBe(200);
    expect(byVenue.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'DECOY-PCT-VENUE',
    ]);
  });

  it('treats _ as a literal character in name and venue searches', async () => {
    const byName = await request(app)
      .get('/api/events/search')
      .query({ name: '_' })
      .set('Authorization', `Bearer ${userToken}`);
    expect(byName.status).toBe(200);
    expect(byName.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'UND-01',
    ]);

    const byVenue = await request(app)
      .get('/api/events/search')
      .query({ venue: '_' })
      .set('Authorization', `Bearer ${userToken}`);
    expect(byVenue.status).toBe(200);
    expect(byVenue.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'DECOY-UND-VENUE',
    ]);
  });

  it('matches Unicode café and CAFÉ case-insensitively against CAFÉ Night', async () => {
    const lowerRes = await request(app)
      .get('/api/events/search')
      .query({ name: 'café' })
      .set('Authorization', `Bearer ${userToken}`);
    expect(lowerRes.status).toBe(200);
    expect(lowerRes.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'CAFE-01',
    ]);

    const upperRes = await request(app)
      .get('/api/events/search')
      .query({ name: 'CAFÉ' })
      .set('Authorization', `Bearer ${userToken}`);
    expect(upperRes.status).toBe(200);
    expect(upperRes.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'CAFE-01',
    ]);
  });
});
