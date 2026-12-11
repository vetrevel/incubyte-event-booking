import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';
import { resetDb } from './helpers/resetDb';

describe('Feature 6 — POST /api/bookings/:id/cancel', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  let ownerToken = '';
  let bookingId = '';

  const futureDate = new Date('2030-12-20T19:00:00.000+05:30');

  beforeEach(async () => {
    await resetDb(prisma);

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const owner = await prisma.user.create({
      data: {
        name: 'Booking Owner',
        email: 'cancel-owner@example.com',
        passwordHash,
        role: 'USER',
      },
    });

    ownerToken = signAuthToken({
      id: owner.id,
      email: owner.email,
      role: 'USER',
    });

    const event = await prisma.event.create({
      data: {
        eventCode: 'CANCEL-01',
        name: 'Cancellable Concert',
        venue: 'Arena',
        category: 'concert',
        dateTime: futureDate,
        ticketPricePaise: 40000,
        seatsAvailable: 7,
      },
    });

    const booking = await prisma.booking.create({
      data: {
        userId: owner.id,
        eventId: event.id,
        tickets: 3,
        unitPricePaise: 40000,
        totalPricePaise: 120000,
        status: 'confirmed',
      },
    });
    bookingId = booking.id;
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('7. returns 401 UNAUTHORIZED when authentication is missing', async () => {
    const res = await request(app).post(`/api/bookings/${bookingId}/cancel`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('8. returns 404 NOT_FOUND for unknown UUID and non-UUID booking IDs', async () => {
    const unknownRes = await request(app)
      .post('/api/bookings/00000000-0000-0000-0000-000000000000/cancel')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(unknownRes.status).toBe(404);
    expect(unknownRes.body.error.code).toBe('NOT_FOUND');

    const nonUuidRes = await request(app)
      .post('/api/bookings/not-a-valid-uuid/cancel')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(nonUuidRes.status).toBe(404);
    expect(nonUuidRes.body.error.code).toBe('NOT_FOUND');
  });
});
