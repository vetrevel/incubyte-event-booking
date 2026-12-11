import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';
import { resetDb } from './helpers/resetDb';

describe('Feature 5 — GET /api/bookings/me', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  let user1Id = '';
  let user2Id = '';
  let user1Token = '';
  let user2Token = '';
  let futureEventId = '';
  let pastEventId = '';

  const futureDate = new Date('2030-12-10T19:00:00.000+05:30');
  const pastDate = new Date('2020-01-10T19:00:00.000+05:30');

  beforeEach(async () => {
    await resetDb(prisma);

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user1 = await prisma.user.create({
      data: {
        name: 'User One',
        email: 'me-user1@example.com',
        passwordHash,
        role: 'USER',
      },
    });
    const user2 = await prisma.user.create({
      data: {
        name: 'User Two',
        email: 'me-user2@example.com',
        passwordHash,
        role: 'USER',
      },
    });

    user1Id = user1.id;
    user2Id = user2.id;
    user1Token = signAuthToken({
      id: user1.id,
      email: user1.email,
      role: 'USER',
    });
    user2Token = signAuthToken({
      id: user2.id,
      email: user2.email,
      role: 'USER',
    });

    const futureEvent = await prisma.event.create({
      data: {
        eventCode: 'ME-FUT',
        name: 'Future Symphony',
        venue: 'Grand Opera',
        category: 'concert',
        dateTime: futureDate,
        ticketPricePaise: 49950,
        seatsAvailable: 100,
      },
    });
    const pastEvent = await prisma.event.create({
      data: {
        eventCode: 'ME-PAST',
        name: 'Past Conference',
        venue: 'Expo Hall',
        category: 'conference',
        dateTime: pastDate,
        ticketPricePaise: 25000,
        seatsAvailable: 50,
      },
    });

    futureEventId = futureEvent.id;
    pastEventId = pastEvent.id;
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('10. returns 401 UNAUTHORIZED when unauthenticated', async () => {
    const res = await request(app).get('/api/bookings/me');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('9. returns 200 with { bookings: [] } when the user has no bookings', async () => {
    const res = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user1Token}`);

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ bookings: [] });
  });

  it('1-3. returns only the authenticated user bookings and isolates different users', async () => {
    const b1 = await prisma.booking.create({
      data: {
        userId: user1Id,
        eventId: futureEventId,
        tickets: 2,
        unitPricePaise: 49950,
        totalPricePaise: 99900,
        status: 'confirmed',
      },
    });
    const b2 = await prisma.booking.create({
      data: {
        userId: user2Id,
        eventId: futureEventId,
        tickets: 1,
        unitPricePaise: 49950,
        totalPricePaise: 49950,
        status: 'confirmed',
      },
    });

    const res1 = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user1Token}`);
    expect(res1.status).toBe(200);
    expect(res1.body.bookings).toHaveLength(1);
    expect(res1.body.bookings[0].id).toBe(b1.id);

    const res2 = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user2Token}`);
    expect(res2.status).toBe(200);
    expect(res2.body.bookings).toHaveLength(1);
    expect(res2.body.bookings[0].id).toBe(b2.id);
  });

  it('4-5. orders bookings newest first by bookedAt with deterministic id tiebreaker', async () => {
    const olderTime = new Date('2026-12-01T10:00:00.000Z');
    const newerTime = new Date('2026-12-02T10:00:00.000Z');

    const olderBooking = await prisma.booking.create({
      data: {
        id: '00000000-0000-0000-0000-000000000001',
        userId: user1Id,
        eventId: futureEventId,
        tickets: 1,
        unitPricePaise: 49950,
        totalPricePaise: 49950,
        bookedAt: olderTime,
        status: 'confirmed',
      },
    });
    const tieHigh = await prisma.booking.create({
      data: {
        id: '00000000-0000-0000-0000-00000000000b',
        userId: user1Id,
        eventId: futureEventId,
        tickets: 1,
        unitPricePaise: 49950,
        totalPricePaise: 49950,
        bookedAt: newerTime,
        status: 'confirmed',
      },
    });
    const tieLow = await prisma.booking.create({
      data: {
        id: '00000000-0000-0000-0000-00000000000a',
        userId: user1Id,
        eventId: futureEventId,
        tickets: 1,
        unitPricePaise: 49950,
        totalPricePaise: 49950,
        bookedAt: newerTime,
        status: 'confirmed',
      },
    });

    const firstRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user1Token}`);
    const secondRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user1Token}`);

    expect(firstRes.status).toBe(200);
    const ids = firstRes.body.bookings.map((b: { id: string }) => b.id);
    expect(ids).toEqual([tieLow.id, tieHigh.id, olderBooking.id]);
    expect(secondRes.body.bookings.map((b: { id: string }) => b.id)).toEqual(ids);
  });

  it('6-8 & 11. includes event summary, computes canCancel accurately, uses rupees, and omits paise fields', async () => {
    const confirmedFuture = await prisma.booking.create({
      data: {
        userId: user1Id,
        eventId: futureEventId,
        tickets: 2,
        unitPricePaise: 49950,
        totalPricePaise: 99900,
        bookedAt: new Date('2026-12-03T10:00:00.000Z'),
        status: 'confirmed',
      },
    });
    const cancelledTime = new Date('2026-12-02T12:00:00.000Z');
    const cancelledFuture = await prisma.booking.create({
      data: {
        userId: user1Id,
        eventId: futureEventId,
        tickets: 1,
        unitPricePaise: 49950,
        totalPricePaise: 49950,
        bookedAt: new Date('2026-12-02T10:00:00.000Z'),
        status: 'cancelled',
        cancelledAt: cancelledTime,
      },
    });
    const confirmedPast = await prisma.booking.create({
      data: {
        userId: user1Id,
        eventId: pastEventId,
        tickets: 3,
        unitPricePaise: 25000,
        totalPricePaise: 75000,
        bookedAt: new Date('2026-12-01T10:00:00.000Z'),
        status: 'confirmed',
      },
    });

    const res = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${user1Token}`);

    expect(res.status).toBe(200);
    expect(res.body.bookings).toHaveLength(3);

    const [first, second, third] = res.body.bookings;

    expect(first).toMatchObject({
      id: confirmedFuture.id,
      eventId: futureEventId,
      tickets: 2,
      unitPrice: 499.5,
      totalPrice: 999,
      status: 'confirmed',
      canCancel: true,
      event: {
        eventCode: 'ME-FUT',
        name: 'Future Symphony',
        venue: 'Grand Opera',
        category: 'concert',
        dateTime: futureDate.toISOString(),
      },
    });
    expect(first).not.toHaveProperty('unitPricePaise');
    expect(first).not.toHaveProperty('totalPricePaise');

    expect(second).toMatchObject({
      id: cancelledFuture.id,
      status: 'cancelled',
      cancelledAt: cancelledTime.toISOString(),
      canCancel: false,
    });
    expect(second).not.toHaveProperty('unitPricePaise');
    expect(second).not.toHaveProperty('totalPricePaise');

    expect(third).toMatchObject({
      id: confirmedPast.id,
      unitPrice: 250,
      totalPrice: 750,
      status: 'confirmed',
      canCancel: false,
      event: {
        eventCode: 'ME-PAST',
        name: 'Past Conference',
        venue: 'Expo Hall',
        category: 'conference',
      },
    });
  });
});
