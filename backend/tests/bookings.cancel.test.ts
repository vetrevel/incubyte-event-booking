import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';
import { resetDb } from './helpers/resetDb';

describe('Feature 6 — POST /api/bookings/:id/cancel', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  let ownerToken = '';
  let otherUserToken = '';
  let adminToken = '';
  let eventId = '';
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
    const otherUser = await prisma.user.create({
      data: {
        name: 'Other User',
        email: 'cancel-other@example.com',
        passwordHash,
        role: 'USER',
      },
    });
    const admin = await prisma.user.create({
      data: {
        name: 'Admin User',
        email: 'cancel-admin@example.com',
        passwordHash,
        role: 'ADMIN',
      },
    });

    ownerToken = signAuthToken({
      id: owner.id,
      email: owner.email,
      role: 'USER',
    });
    otherUserToken = signAuthToken({
      id: otherUser.id,
      email: otherUser.email,
      role: 'USER',
    });
    adminToken = signAuthToken({
      id: admin.id,
      email: admin.email,
      role: 'ADMIN',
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

    eventId = event.id;
    bookingId = booking.id;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('1. cancels booking atomically, sets cancelledAt, and restores seats once', async () => {
    const res = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(200);
    expect(res.body.booking).toMatchObject({
      id: bookingId,
      eventId,
      tickets: 3,
      unitPrice: 400,
      totalPrice: 1200,
      status: 'cancelled',
    });
    expect(typeof res.body.booking.cancelledAt).toBe('string');
    expect(res.body.booking).not.toHaveProperty('unitPricePaise');
    expect(res.body.booking).not.toHaveProperty('totalPricePaise');

    const storedBooking = await prisma.booking.findUnique({
      where: { id: bookingId },
    });
    expect(storedBooking!.status).toBe('cancelled');
    expect(storedBooking!.cancelledAt).not.toBeNull();

    const storedEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(storedEvent!.seatsAvailable).toBe(10);
  });

  it('2. returns 403 FORBIDDEN when a different user tries to cancel and leaves booking & seats unchanged', async () => {
    const res = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${otherUserToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');

    const storedBooking = await prisma.booking.findUnique({
      where: { id: bookingId },
    });
    expect(storedBooking!.status).toBe('confirmed');
    expect(storedBooking!.cancelledAt).toBeNull();

    const storedEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(storedEvent!.seatsAvailable).toBe(7);
  });

  it('3. returns 409 BOOKING_ALREADY_CANCELLED on second cancellation and does not restore seats twice', async () => {
    const firstRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(firstRes.status).toBe(200);

    const secondRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(secondRes.status).toBe(409);
    expect(secondRes.body.error.code).toBe('BOOKING_ALREADY_CANCELLED');

    const storedEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(storedEvent!.seatsAvailable).toBe(10);
  });

  it('4. returns 409 EVENT_STARTED when event has already started and leaves booking & seats unchanged', async () => {
    await prisma.event.update({
      where: { id: eventId },
      data: { dateTime: new Date('2020-01-01T10:00:00.000+05:30') },
    });

    const res = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_STARTED');

    const storedBooking = await prisma.booking.findUnique({
      where: { id: bookingId },
    });
    expect(storedBooking!.status).toBe('confirmed');
    expect(storedBooking!.cancelledAt).toBeNull();

    const storedEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(storedEvent!.seatsAvailable).toBe(7);
  });

  it('5. concurrent cancellation: two simultaneous requests allow 1 (200) and reject 1 (409), restoring seats once', async () => {
    const responses = await Promise.all([
      request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`),
      request(app)
        .post(`/api/bookings/${bookingId}/cancel`)
        .set('Authorization', `Bearer ${ownerToken}`),
    ]);

    const successes = responses.filter((r) => r.status === 200);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].body.error.code).toBe('BOOKING_ALREADY_CANCELLED');

    const storedBooking = await prisma.booking.findUnique({
      where: { id: bookingId },
    });
    expect(storedBooking!.status).toBe('cancelled');

    const storedEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(storedEvent!.seatsAvailable).toBe(10);
  });

  it('6. supports rebooking the same event after cancellation and shows both records in GET /api/bookings/me', async () => {
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(cancelRes.status).toBe(200);

    const rebookRes = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ tickets: 2 });
    expect(rebookRes.status).toBe(201);

    const meRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(meRes.status).toBe(200);
    expect(meRes.body.bookings).toHaveLength(2);

    const oldRecord = meRes.body.bookings.find(
      (b: { id: string }) => b.id === bookingId,
    );
    const newRecord = meRes.body.bookings.find(
      (b: { id: string }) => b.id === rebookRes.body.booking.id,
    );

    expect(oldRecord).toMatchObject({ status: 'cancelled', canCancel: false });
    expect(newRecord).toMatchObject({
      status: 'confirmed',
      tickets: 2,
      canCancel: true,
    });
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

  it('9. prevents an ADMIN from cancelling another user booking (returns 403 FORBIDDEN)', async () => {
    const res = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');

    const storedBooking = await prisma.booking.findUnique({
      where: { id: bookingId },
    });
    expect(storedBooking!.status).toBe('confirmed');
  });

  it('10. returns 403 FORBIDDEN when non-owner tries to cancel an already-cancelled booking', async () => {
    await prisma.booking.update({
      where: { id: bookingId },
      data: { status: 'cancelled', cancelledAt: new Date() },
    });

    const res = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${otherUserToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');

    const storedEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(storedEvent!.seatsAvailable).toBe(7);
  });

  it('11. forbids cancellation (409 EVENT_STARTED) and reports canCancel: false when event dateTime equals now', async () => {
    const exactNow = new Date();
    await prisma.event.update({
      where: { id: eventId },
      data: { dateTime: exactNow },
    });

    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(exactNow);

    const meRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(meRes.status).toBe(200);
    const mine = meRes.body.bookings.find(
      (b: { id: string }) => b.id === bookingId,
    );
    expect(mine.canCancel).toBe(false);

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set('Authorization', `Bearer ${ownerToken}`);
    expect(cancelRes.status).toBe(409);
    expect(cancelRes.body.error.code).toBe('EVENT_STARTED');

    const storedBooking = await prisma.booking.findUnique({
      where: { id: bookingId },
    });
    expect(storedBooking!.status).toBe('confirmed');
    expect(storedBooking!.cancelledAt).toBeNull();

    const storedEvent = await prisma.event.findUnique({ where: { id: eventId } });
    expect(storedEvent!.seatsAvailable).toBe(7);
  });
});
