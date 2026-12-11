import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';
import { resetDb } from './helpers/resetDb';

describe('Feature 3 — POST /api/events/:id/add-seats', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  let adminToken = '';
  let userToken = '';
  let futureEventId = '';
  let pastEventId = '';

  beforeEach(async () => {
    await resetDb(prisma);

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const admin = await prisma.user.create({
      data: {
        name: 'Seats Admin',
        email: 'seats-admin@example.com',
        passwordHash,
        role: 'ADMIN',
      },
    });
    const user = await prisma.user.create({
      data: {
        name: 'Seats User',
        email: 'seats-user@example.com',
        passwordHash,
        role: 'USER',
      },
    });

    adminToken = signAuthToken({
      id: admin.id,
      email: admin.email,
      role: 'ADMIN',
    });
    userToken = signAuthToken({
      id: user.id,
      email: user.email,
      role: 'USER',
    });

    const futureEvent = await prisma.event.create({
      data: {
        eventCode: 'SEAT-FUT',
        name: 'Upcoming Show',
        venue: 'Main Hall',
        category: 'concert',
        dateTime: new Date('2030-11-01T19:00:00.000+05:30'),
        ticketPricePaise: 50000,
        seatsAvailable: 100,
      },
    });
    const pastEvent = await prisma.event.create({
      data: {
        eventCode: 'SEAT-PAST',
        name: 'Started Show',
        venue: 'Side Hall',
        category: 'theatre',
        dateTime: new Date('2020-01-01T19:00:00.000+05:30'),
        ticketPricePaise: 30000,
        seatsAvailable: 10,
      },
    });

    futureEventId = futureEvent.id;
    pastEventId = pastEvent.id;
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app)
      .post(`/api/events/${futureEventId}/add-seats`)
      .send({ seats: 10 });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 403 when an authenticated regular USER attempts to add seats', async () => {
    const res = await request(app)
      .post(`/api/events/${futureEventId}/add-seats`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ seats: 10 });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');

    const stored = await prisma.event.findUnique({ where: { id: futureEventId } });
    expect(stored!.seatsAvailable).toBe(100);
  });

  it('atomically increments seatsAvailable as ADMIN and returns 200 with { event }', async () => {
    const res = await request(app)
      .post(`/api/events/${futureEventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 25 });

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({
      id: futureEventId,
      eventCode: 'SEAT-FUT',
      seatsAvailable: 125,
      ticketPrice: 500,
    });
    expect(res.body.event).not.toHaveProperty('ticketPricePaise');

    const stored = await prisma.event.findUnique({ where: { id: futureEventId } });
    expect(stored!.seatsAvailable).toBe(125);
  });

  it('allows adding seats even if the event has already started', async () => {
    const res = await request(app)
      .post(`/api/events/${pastEventId}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 15 });

    expect(res.status).toBe(200);
    expect(res.body.event.seatsAvailable).toBe(25);
  });

  it('rejects invalid seat counts with 400 VALIDATION_ERROR without modifying seats', async () => {
    const invalidPayloads = [
      {},
      { seats: '10' },
      { seats: 0 },
      { seats: -5 },
      { seats: 1.5 },
      { seats: 1e20 },
      { seats: 1_000_001 },
    ];

    for (const payload of invalidPayloads) {
      const res = await request(app)
        .post(`/api/events/${futureEventId}/add-seats`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    const stored = await prisma.event.findUnique({ where: { id: futureEventId } });
    expect(stored!.seatsAvailable).toBe(100);
  });

  it('returns 404 NOT_FOUND for unknown or non-UUID event IDs', async () => {
    const missingUuidRes = await request(app)
      .post('/api/events/00000000-0000-0000-0000-000000000000/add-seats')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 10 });
    expect(missingUuidRes.status).toBe(404);
    expect(missingUuidRes.body.error.code).toBe('NOT_FOUND');

    const nonUuidRes = await request(app)
      .post('/api/events/not-a-uuid/add-seats')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 10 });
    expect(nonUuidRes.status).toBe(404);
    expect(nonUuidRes.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 409 SEATS_LIMIT_EXCEEDED when adding seats exceeds signed 32-bit int max and succeeds up to exact limit', async () => {
    const nearMaxEvent = await prisma.event.create({
      data: {
        eventCode: 'SEAT-MAX',
        name: 'Near Limit Show',
        venue: 'Mega Dome',
        category: 'concert',
        dateTime: new Date('2030-11-02T19:00:00.000+05:30'),
        ticketPricePaise: 10000,
        seatsAvailable: 2_147_483_000,
      },
    });

    const overflowRes = await request(app)
      .post(`/api/events/${nearMaxEvent.id}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 1000 });

    expect(overflowRes.status).toBe(409);
    expect(overflowRes.body.error.code).toBe('SEATS_LIMIT_EXCEEDED');

    const unchanged = await prisma.event.findUnique({
      where: { id: nearMaxEvent.id },
    });
    expect(unchanged!.seatsAvailable).toBe(2_147_483_000);

    const exactRes = await request(app)
      .post(`/api/events/${nearMaxEvent.id}/add-seats`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seats: 647 });

    expect(exactRes.status).toBe(200);
    expect(exactRes.body.event.seatsAvailable).toBe(2_147_483_647);

    const updated = await prisma.event.findUnique({
      where: { id: nearMaxEvent.id },
    });
    expect(updated!.seatsAvailable).toBe(2_147_483_647);
  });
});
