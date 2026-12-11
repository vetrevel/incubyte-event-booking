import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';
import { resetDb } from './helpers/resetDb';

describe('Feature 4 — POST /api/events/:id/book', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  let userToken = '';
  let futureEventId = '';

  const futureDate = new Date('2030-12-01T19:00:00.000+05:30');

  beforeEach(async () => {
    await resetDb(prisma);

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await prisma.user.create({
      data: {
        name: 'Booking User',
        email: 'book-user@example.com',
        passwordHash,
        role: 'USER',
      },
    });

    userToken = signAuthToken({
      id: user.id,
      email: user.email,
      role: 'USER',
    });

    const futureEvent = await prisma.event.create({
      data: {
        eventCode: 'BOOK-001',
        name: 'Rock Concert',
        venue: 'City Stadium',
        category: 'concert',
        dateTime: futureDate,
        ticketPricePaise: 50000,
        seatsAvailable: 10,
      },
    });

    futureEventId = futureEvent.id;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('8. returns 404 NOT_FOUND for unknown or non-UUID event IDs', async () => {
    const unknownRes = await request(app)
      .post('/api/events/00000000-0000-0000-0000-000000000000/book')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });
    expect(unknownRes.status).toBe(404);
    expect(unknownRes.body.error.code).toBe('NOT_FOUND');

    const nonUuidRes = await request(app)
      .post('/api/events/not-a-uuid/book')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });
    expect(nonUuidRes.status).toBe(404);
    expect(nonUuidRes.body.error.code).toBe('NOT_FOUND');
  });

  it('9. returns 401 UNAUTHORIZED when unauthenticated', async () => {
    const res = await request(app)
      .post(`/api/events/${futureEventId}/book`)
      .send({ tickets: 1 });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
