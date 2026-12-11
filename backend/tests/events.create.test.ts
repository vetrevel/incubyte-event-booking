import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';

describe('Feature a — POST /api/events', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  let adminToken = '';
  let userToken = '';

  const futureIso = () => new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  beforeEach(async () => {
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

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
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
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
});
