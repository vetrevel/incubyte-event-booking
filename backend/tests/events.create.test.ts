import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';
import { resetDb } from './helpers/resetDb';

describe('Feature a — POST /api/events', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  let adminToken = '';
  let userToken = '';

  const futureIso = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  beforeEach(async () => {
    await resetDb(prisma);

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const admin = await prisma.user.create({
      data: {
        name: 'Admin User',
        email: 'events-admin@example.com',
        passwordHash,
        role: 'ADMIN',
      },
    });
    const regularUser = await prisma.user.create({
      data: {
        name: 'Regular User',
        email: 'events-user@example.com',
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
      id: regularUser.id,
      email: regularUser.email,
      role: 'USER',
    });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('returns 401 when no authentication token is provided', async () => {
    const res = await request(app).post('/api/events').send({
      eventCode: 'CON-001',
      name: 'Rock Night',
      venue: 'City Arena',
      category: 'concert',
      dateTime: futureIso(),
      ticketPrice: 499.95,
      seatsAvailable: 100,
    });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 403 when a regular USER tries to create an event', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${userToken}`)
      .send({
        eventCode: 'CON-001',
        name: 'Rock Night',
        venue: 'City Arena',
        category: 'concert',
        dateTime: futureIso(),
        ticketPrice: 499.95,
        seatsAvailable: 100,
      });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('creates an event as ADMIN, normalizes fields, and stores integer paise', async () => {
    const futureIst = '2030-05-15T19:30:00+05:30';
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: '  con-101  ',
        name: '  Indie Rock Night  ',
        venue: '  Grand Arena  ',
        category: '  CoNcErT  ',
        dateTime: futureIst,
        ticketPrice: 499.95,
        seatsAvailable: 150,
      });

    expect(res.status).toBe(201);
    expect(res.body.event).toMatchObject({
      eventCode: 'CON-101',
      name: 'Indie Rock Night',
      venue: 'Grand Arena',
      category: 'concert',
      ticketPrice: 499.95,
      seatsAvailable: 150,
    });
    expect(res.body.event).not.toHaveProperty('ticketPricePaise');
    expect(typeof res.body.event.id).toBe('string');

    const stored = await prisma.event.findUnique({
      where: { eventCode: 'CON-101' },
    });
    expect(stored).not.toBeNull();
    expect(stored!.ticketPricePaise).toBe(49995);
    expect(stored!.dateTime.toISOString()).toBe(new Date(futureIst).toISOString());
  });

  it('allows free events (ticketPrice: 0) and zero initial seatsAvailable', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'FREE-01',
        name: 'Community Meetup',
        venue: 'Tech Hub',
        category: 'conference',
        dateTime: futureIso(),
        ticketPrice: 0,
        seatsAvailable: 0,
      });

    expect(res.status).toBe(201);
    expect(res.body.event.ticketPrice).toBe(0);
    expect(res.body.event.seatsAvailable).toBe(0);
  });

  it('returns 400 when dateTime has no timezone or is in the past', async () => {
    const noTzRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'BAD-TZ',
        name: 'No Timezone',
        venue: 'Hall A',
        category: 'conference',
        dateTime: '2030-05-15T19:30:00',
        ticketPrice: 100,
        seatsAvailable: 10,
      });
    expect(noTzRes.status).toBe(400);
    expect(noTzRes.body.error.code).toBe('VALIDATION_ERROR');

    const pastIso = new Date(Date.now() - 60_000).toISOString();
    const pastRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PAST-01',
        name: 'Past Event',
        venue: 'Hall A',
        category: 'conference',
        dateTime: pastIso,
        ticketPrice: 100,
        seatsAvailable: 10,
      });
    expect(pastRes.status).toBe(400);
    expect(pastRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 400 for invalid ticketPrice (>2 decimals or negative) or non-integer/negative seatsAvailable', async () => {
    const base = {
      eventCode: 'BAD-NUM',
      name: 'Invalid Numbers',
      venue: 'Hall B',
      category: 'sports',
      dateTime: futureIso(),
      ticketPrice: 100,
      seatsAvailable: 10,
    };

    const badDecimal = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...base, ticketPrice: 10.999 });
    expect(badDecimal.status).toBe(400);

    const negPrice = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...base, ticketPrice: -1 });
    expect(negPrice.status).toBe(400);

    const floatSeats = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...base, seatsAvailable: 5.5 });
    expect(floatSeats.status).toBe(400);

    const negSeats = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ...base, seatsAvailable: -5 });
    expect(negSeats.status).toBe(400);
  });

  it('returns 409 for duplicate eventCode (normalized)', async () => {
    const payload = {
      eventCode: 'DUP-100',
      name: 'First Show',
      venue: 'Venue One',
      category: 'theatre',
      dateTime: futureIso(),
      ticketPrice: 250,
      seatsAvailable: 50,
    };

    const first = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send(payload);
    expect(first.status).toBe(201);

    const dup = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        ...payload,
        eventCode: '  dup-100  ',
        name: 'Second Show',
      });
    expect(dup.status).toBe(409);
    expect(dup.body.error).toMatchObject({
      code: 'CONFLICT',
      message: expect.stringMatching(/eventCode/i),
    });
  });

  it('returns 409 when concurrent duplicate eventCode triggers database unique constraint (P2002)', async () => {
    const payload = {
      eventCode: 'RACE-01',
      name: 'Concurrent Event',
      venue: 'Stadium',
      category: 'sports',
      dateTime: futureIso(),
      ticketPrice: 500,
      seatsAvailable: 200,
    };

    const [res1, res2] = await Promise.all([
      request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload),
      request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send(payload),
    ]);

    const statuses = [res1.status, res2.status].sort((a, b) => a - b);
    expect(statuses).toEqual([201, 409]);
  });

  it('returns 400 VALIDATION_ERROR for an empty POST body', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: expect.any(String),
    });
  });

  it('returns 400 INVALID_JSON with standard error shape for malformed JSON body', async () => {
    const res = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .set('Content-Type', 'application/json')
      .send('{"name": "broken json');

    expect(res.status).toBe(400);
    expect(res.body).toEqual({
      error: {
        code: 'INVALID_JSON',
        message: expect.any(String),
      },
    });
    expect(res.body.error.message.trim().length).toBeGreaterThan(0);
  });

  it('converts 19.99 and 0.29 rupees to 1999 and 29 paise accurately', async () => {
    const res1 = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PAISE-1999',
        name: 'Precision Event One',
        venue: 'Hall One',
        category: 'concert',
        dateTime: futureIso(),
        ticketPrice: 19.99,
        seatsAvailable: 25,
      });
    expect(res1.status).toBe(201);
    expect(res1.body.event.ticketPrice).toBe(19.99);
    expect(res1.body.event).not.toHaveProperty('ticketPricePaise');

    const res2 = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PAISE-0029',
        name: 'Precision Event Two',
        venue: 'Hall Two',
        category: 'concert',
        dateTime: futureIso(),
        ticketPrice: 0.29,
        seatsAvailable: 25,
      });
    expect(res2.status).toBe(201);
    expect(res2.body.event.ticketPrice).toBe(0.29);
    expect(res2.body.event).not.toHaveProperty('ticketPricePaise');

    const stored1 = await prisma.event.findUnique({
      where: { eventCode: 'PAISE-1999' },
    });
    const stored2 = await prisma.event.findUnique({
      where: { eventCode: 'PAISE-0029' },
    });
    expect(stored1!.ticketPricePaise).toBe(1999);
    expect(stored2!.ticketPricePaise).toBe(29);
  });

  it('accepts max ticketPrice 21474836.47 and rejects 21474836.48 and 99999999999 with 400 VALIDATION_ERROR', async () => {
    const okRes = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PRICE-MAX',
        name: 'Max Price Event',
        venue: 'Main Hall',
        category: 'concert',
        dateTime: futureIso(),
        ticketPrice: 21474836.47,
        seatsAvailable: 10,
      });
    expect(okRes.status).toBe(201);
    expect(okRes.body.event.ticketPrice).toBe(21474836.47);

    const overByCent = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PRICE-OVER1',
        name: 'Over Price Event',
        venue: 'Main Hall',
        category: 'concert',
        dateTime: futureIso(),
        ticketPrice: 21474836.48,
        seatsAvailable: 10,
      });
    expect(overByCent.status).toBe(400);
    expect(overByCent.body.error.code).toBe('VALIDATION_ERROR');

    const hugePrice = await request(app)
      .post('/api/events')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: 'PRICE-OVER2',
        name: 'Huge Price Event',
        venue: 'Main Hall',
        category: 'concert',
        dateTime: futureIso(),
        ticketPrice: 99999999999,
        seatsAvailable: 10,
      });
    expect(hugePrice.status).toBe(400);
    expect(hugePrice.body.error.code).toBe('VALIDATION_ERROR');
  });
});
