import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';
import { resetDb } from './helpers/resetDb';

describe('Feature d — PUT /api/events/:id', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  let adminToken = '';
  let userToken = '';
  let event1Id = '';
  let event2Id = '';

  beforeEach(async () => {
    await resetDb(prisma);

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const admin = await prisma.user.create({
      data: {
        name: 'Update Admin',
        email: 'update-admin@example.com',
        passwordHash,
        role: 'ADMIN',
      },
    });
    const user = await prisma.user.create({
      data: {
        name: 'Update User',
        email: 'update-user@example.com',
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

    const event1 = await prisma.event.create({
      data: {
        eventCode: 'EVT-001',
        name: 'Original Show',
        venue: 'Original Venue',
        category: 'concert',
        dateTime: new Date('2030-09-01T19:00:00.000+05:30'),
        ticketPricePaise: 30000,
        seatsAvailable: 100,
      },
    });
    const event2 = await prisma.event.create({
      data: {
        eventCode: 'EVT-002',
        name: 'Second Show',
        venue: 'Second Venue',
        category: 'theatre',
        dateTime: new Date('2030-09-05T19:00:00.000+05:30'),
        ticketPricePaise: 45000,
        seatsAvailable: 50,
      },
    });

    event1Id = event1.id;
    event2Id = event2.id;
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('returns 401 when unauthenticated and 403 for USER', async () => {
    const unauth = await request(app)
      .put(`/api/events/${event1Id}`)
      .send({ name: 'Updated Name' });
    expect(unauth.status).toBe(401);

    const forbidden = await request(app)
      .put(`/api/events/${event1Id}`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ name: 'Updated Name' });
    expect(forbidden.status).toBe(403);
  });

  it('performs a partial update as ADMIN and normalizes updated fields', async () => {
    const res = await request(app)
      .put(`/api/events/${event1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        name: '  Updated Show Title  ',
        category: '  SpOrTs  ',
        ticketPrice: 549.75,
      });

    expect(res.status).toBe(200);
    expect(res.body.event).toMatchObject({
      id: event1Id,
      eventCode: 'EVT-001',
      name: 'Updated Show Title',
      venue: 'Original Venue',
      category: 'sports',
      ticketPrice: 549.75,
      seatsAvailable: 100,
    });
    expect(res.body.event).not.toHaveProperty('ticketPricePaise');

    const stored = await prisma.event.findUnique({ where: { id: event1Id } });
    expect(stored!.ticketPricePaise).toBe(54975);
  });

  it('allows updating an event with its own eventCode', async () => {
    const res = await request(app)
      .put(`/api/events/${event1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        eventCode: '  evt-001  ',
        venue: 'Renovated Hall',
      });

    expect(res.status).toBe(200);
    expect(res.body.event.eventCode).toBe('EVT-001');
    expect(res.body.event.venue).toBe('Renovated Hall');
  });

  it('returns 409 when updating eventCode to one belonging to another event', async () => {
    const res = await request(app)
      .put(`/api/events/${event1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ eventCode: 'evt-002' });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('CONFLICT');
  });

  it('returns 409 when concurrent update triggers database P2002 on eventCode', async () => {
    const event3 = await prisma.event.create({
      data: {
        eventCode: 'EVT-003',
        name: 'Third Show',
        venue: 'Third Venue',
        category: 'conference',
        dateTime: new Date('2030-09-10T10:00:00.000+05:30'),
        ticketPricePaise: 10000,
        seatsAvailable: 20,
      },
    });

    const [res1, res2] = await Promise.all([
      request(app)
        .put(`/api/events/${event1Id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'SHARED-CODE' }),
      request(app)
        .put(`/api/events/${event3.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'SHARED-CODE' }),
    ]);

    expect([res1.status, res2.status].sort((a, b) => a - b)).toEqual([200, 409]);
  });

  it('returns 404 when event id does not exist', async () => {
    const res = await request(app)
      .put('/api/events/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Does Not Exist' });

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 400 when body is empty or supplied dateTime is in the past or invalid', async () => {
    const emptyRes = await request(app)
      .put(`/api/events/${event2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});
    expect(emptyRes.status).toBe(400);
    expect(emptyRes.body.error.code).toBe('VALIDATION_ERROR');

    const pastRes = await request(app)
      .put(`/api/events/${event2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dateTime: new Date(Date.now() - 60_000).toISOString() });
    expect(pastRes.status).toBe(400);
    expect(pastRes.body.error.code).toBe('VALIDATION_ERROR');

    const noTzRes = await request(app)
      .put(`/api/events/${event2Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ dateTime: '2030-09-05T19:00:00' });
    expect(noTzRes.status).toBe(400);
    expect(noTzRes.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('returns 404 NOT_FOUND with standard error shape for non-UUID event id', async () => {
    const res = await request(app)
      .put('/api/events/not-a-valid-uuid')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Should Not Crash' });

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: expect.any(String),
      },
    });
  });

  it('rejects PUT containing seatsAvailable with 400 VALIDATION_ERROR directing to add-seats', async () => {
    const res = await request(app)
      .put(`/api/events/${event1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ seatsAvailable: 250 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.message).toMatch(/add-seats/i);

    const combinedRes = await request(app)
      .put(`/api/events/${event1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'Should Not Update', seatsAvailable: 0 });

    expect(combinedRes.status).toBe(400);
    expect(combinedRes.body.error.code).toBe('VALIDATION_ERROR');

    const stored = await prisma.event.findUnique({ where: { id: event1Id } });
    expect(stored!.seatsAvailable).toBe(100);
    expect(stored!.name).toBe('Original Show');
  });

  it('accepts max ticketPrice 21474836.47 and rejects 21474836.48 and 99999999999 with 400 VALIDATION_ERROR', async () => {
    const overByCent = await request(app)
      .put(`/api/events/${event1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 21474836.48 });
    expect(overByCent.status).toBe(400);
    expect(overByCent.body.error.code).toBe('VALIDATION_ERROR');

    const hugePrice = await request(app)
      .put(`/api/events/${event1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 99999999999 });
    expect(hugePrice.status).toBe(400);
    expect(hugePrice.body.error.code).toBe('VALIDATION_ERROR');

    const okRes = await request(app)
      .put(`/api/events/${event1Id}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 21474836.47 });
    expect(okRes.status).toBe(200);
    expect(okRes.body.event.ticketPrice).toBe(21474836.47);
  });
});
