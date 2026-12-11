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

  let adminToken = '';
  let userToken = '';
  let userId = '';
  let futureEventId = '';
  let freeEventId = '';
  let pastEventId = '';

  const futureDate = new Date('2030-12-01T19:00:00.000+05:30');

  beforeEach(async () => {
    await resetDb(prisma);

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const admin = await prisma.user.create({
      data: {
        name: 'Booking Admin',
        email: 'book-admin@example.com',
        passwordHash,
        role: 'ADMIN',
      },
    });
    const user = await prisma.user.create({
      data: {
        name: 'Booking User',
        email: 'book-user@example.com',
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
    userId = user.id;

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
    const freeEvent = await prisma.event.create({
      data: {
        eventCode: 'BOOK-FREE',
        name: 'Open Meetup',
        venue: 'Town Hall',
        category: 'conference',
        dateTime: futureDate,
        ticketPricePaise: 0,
        seatsAvailable: 10,
      },
    });
    const pastEvent = await prisma.event.create({
      data: {
        eventCode: 'BOOK-PAST',
        name: 'Past Concert',
        venue: 'Old Venue',
        category: 'concert',
        dateTime: new Date('2020-01-01T18:00:00.000+05:30'),
        ticketPricePaise: 25000,
        seatsAvailable: 10,
      },
    });

    futureEventId = futureEvent.id;
    freeEventId = freeEvent.id;
    pastEventId = pastEvent.id;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('1. books tickets atomically, decreases seats, stores price snapshot, and returns rupees without paise fields', async () => {
    const res = await request(app)
      .post(`/api/events/${futureEventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      eventId: futureEventId,
      tickets: 2,
      unitPrice: 500,
      totalPrice: 1000,
      status: 'confirmed',
    });
    expect(typeof res.body.booking.id).toBe('string');
    expect(typeof res.body.booking.bookedAt).toBe('string');
    expect(res.body.booking).not.toHaveProperty('unitPricePaise');
    expect(res.body.booking).not.toHaveProperty('totalPricePaise');

    const updatedEvent = await prisma.event.findUnique({
      where: { id: futureEventId },
    });
    expect(updatedEvent!.seatsAvailable).toBe(8);

    const storedBooking = await prisma.booking.findUnique({
      where: { id: res.body.booking.id },
    });
    expect(storedBooking).not.toBeNull();
    expect(storedBooking!.userId).toBe(userId);
    expect(storedBooking!.unitPricePaise).toBe(50000);
    expect(storedBooking!.totalPricePaise).toBe(100000);
    expect(storedBooking!.status).toBe('confirmed');
  });

  it('2. books a free event (ticketPrice = 0) with totalPrice = 0', async () => {
    const res = await request(app)
      .post(`/api/events/${freeEventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 3 });

    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      eventId: freeEventId,
      tickets: 3,
      unitPrice: 0,
      totalPrice: 0,
      status: 'confirmed',
    });
  });

  it('3. allows booking all remaining seats, drops seats to zero, and rejects next booking with 409 INSUFFICIENT_SEATS', async () => {
    const first = await request(app)
      .post(`/api/events/${futureEventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 10 });
    expect(first.status).toBe(201);

    const eventAfter = await prisma.event.findUnique({
      where: { id: futureEventId },
    });
    expect(eventAfter!.seatsAvailable).toBe(0);

    const next = await request(app)
      .post(`/api/events/${futureEventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });
    expect(next.status).toBe(409);
    expect(next.body.error.code).toBe('INSUFFICIENT_SEATS');
  });

  it('4. rejects invalid ticket quantities with 400 VALIDATION_ERROR without changing seats', async () => {
    const invalidPayloads = [
      {},
      { tickets: '2' },
      { tickets: 0 },
      { tickets: -2 },
      { tickets: 1.5 },
      { tickets: 1e20 },
    ];

    for (const payload of invalidPayloads) {
      const res = await request(app)
        .post(`/api/events/${futureEventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send(payload);

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    const stored = await prisma.event.findUnique({ where: { id: futureEventId } });
    expect(stored!.seatsAvailable).toBe(10);
  });

  it('5. returns 409 EVENT_STARTED when event dateTime is in the past and leaves seats unchanged', async () => {
    const res = await request(app)
      .post(`/api/events/${pastEventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_STARTED');

    const stored = await prisma.event.findUnique({ where: { id: pastEventId } });
    expect(stored!.seatsAvailable).toBe(10);
  });

  it('6. returns 409 EVENT_STARTED when event dateTime equals now', async () => {
    const exactNow = new Date();
    const nowEvent = await prisma.event.create({
      data: {
        eventCode: 'BOOK-NOW',
        name: 'Starting Exactly Now',
        venue: 'Main Hall',
        category: 'concert',
        dateTime: exactNow,
        ticketPricePaise: 25000,
        seatsAvailable: 10,
      },
    });

    vi.useFakeTimers();
    vi.setSystemTime(exactNow);

    const res = await request(app)
      .post(`/api/events/${nowEvent.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 1 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('EVENT_STARTED');

    const stored = await prisma.event.findUnique({ where: { id: nowEvent.id } });
    expect(stored!.seatsAvailable).toBe(10);
  });

  it('7. returns 409 INSUFFICIENT_SEATS when requested tickets exceed seatsAvailable', async () => {
    const res = await request(app)
      .post(`/api/events/${futureEventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 11 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_SEATS');

    const stored = await prisma.event.findUnique({ where: { id: futureEventId } });
    expect(stored!.seatsAvailable).toBe(10);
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

  it('10. concurrency test A: 10 simultaneous 1-ticket requests for 5 seats allow 5 and reject 5 with 409', async () => {
    const limitedEvent = await prisma.event.create({
      data: {
        eventCode: 'CONC-A',
        name: 'Limited Event A',
        venue: 'Small Room',
        category: 'concert',
        dateTime: futureDate,
        ticketPricePaise: 10000,
        seatsAvailable: 5,
      },
    });

    const responses = await Promise.all(
      Array.from({ length: 10 }, () =>
        request(app)
          .post(`/api/events/${limitedEvent.id}/book`)
          .set('Authorization', `Bearer ${userToken}`)
          .send({ tickets: 1 }),
      ),
    );

    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(5);
    expect(conflicts).toHaveLength(5);
    for (const conflict of conflicts) {
      expect(conflict.body.error.code).toBe('INSUFFICIENT_SEATS');
    }

    const updated = await prisma.event.findUnique({
      where: { id: limitedEvent.id },
    });
    expect(updated!.seatsAvailable).toBe(0);

    const bookingCount = await prisma.booking.count({
      where: { eventId: limitedEvent.id },
    });
    expect(bookingCount).toBe(5);
  });

  it('11. concurrency test B: 2 simultaneous 3-ticket requests for 5 seats allow 1 and reject 1 with 409', async () => {
    const limitedEvent = await prisma.event.create({
      data: {
        eventCode: 'CONC-B',
        name: 'Limited Event B',
        venue: 'Medium Room',
        category: 'theatre',
        dateTime: futureDate,
        ticketPricePaise: 20000,
        seatsAvailable: 5,
      },
    });

    const responses = await Promise.all([
      request(app)
        .post(`/api/events/${limitedEvent.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 3 }),
      request(app)
        .post(`/api/events/${limitedEvent.id}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets: 3 }),
    ]);

    const successes = responses.filter((r) => r.status === 201);
    const conflicts = responses.filter((r) => r.status === 409);

    expect(successes).toHaveLength(1);
    expect(conflicts).toHaveLength(1);
    expect(conflicts[0].body.error.code).toBe('INSUFFICIENT_SEATS');

    const updated = await prisma.event.findUnique({
      where: { id: limitedEvent.id },
    });
    expect(updated!.seatsAvailable).toBe(2);

    const bookingCount = await prisma.booking.count({
      where: { eventId: limitedEvent.id },
    });
    expect(bookingCount).toBe(1);
  });

  it('12. preserves price snapshot on existing bookings after event ticketPrice is updated via PUT', async () => {
    const firstBookingRes = await request(app)
      .post(`/api/events/${futureEventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(firstBookingRes.status).toBe(201);

    const updatePriceRes = await request(app)
      .put(`/api/events/${futureEventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 800 });
    expect(updatePriceRes.status).toBe(200);

    const secondBookingRes = await request(app)
      .post(`/api/events/${futureEventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(secondBookingRes.status).toBe(201);

    const firstStored = await prisma.booking.findUnique({
      where: { id: firstBookingRes.body.booking.id },
    });
    const secondStored = await prisma.booking.findUnique({
      where: { id: secondBookingRes.body.booking.id },
    });

    expect(firstStored!.unitPricePaise).toBe(50000);
    expect(firstStored!.totalPricePaise).toBe(100000);
    expect(secondStored!.unitPricePaise).toBe(80000);
    expect(secondStored!.totalPricePaise).toBe(160000);
  });

  it('returns 400 BOOKING_TOTAL_TOO_LARGE without modifying seats when unitPricePaise * tickets exceeds signed 32-bit int', async () => {
    const expensiveEvent = await prisma.event.create({
      data: {
        eventCode: 'OVERFLOW-01',
        name: 'Luxury Gala',
        venue: 'Palace',
        category: 'concert',
        dateTime: futureDate,
        ticketPricePaise: 100_000_000,
        seatsAvailable: 100,
      },
    });

    const res = await request(app)
      .post(`/api/events/${expensiveEvent.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 25 });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('BOOKING_TOTAL_TOO_LARGE');

    const stored = await prisma.event.findUnique({
      where: { id: expensiveEvent.id },
    });
    expect(stored!.seatsAvailable).toBe(100);

    const bookingsCount = await prisma.booking.count({
      where: { eventId: expensiveEvent.id },
    });
    expect(bookingsCount).toBe(0);
  });

  it('rejects tickets exceeding signed 32-bit int (2147483648 and MAX_SAFE_INTEGER) with 400 VALIDATION_ERROR without changing seats', async () => {
    for (const tickets of [2_147_483_648, Number.MAX_SAFE_INTEGER]) {
      const res = await request(app)
        .post(`/api/events/${futureEventId}/book`)
        .set('Authorization', `Bearer ${userToken}`)
        .send({ tickets });

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    }

    const stored = await prisma.event.findUnique({ where: { id: futureEventId } });
    expect(stored!.seatsAvailable).toBe(10);
  });

  it('allows tickets at max signed 32-bit int (2147483647) through validation and returns 409 INSUFFICIENT_SEATS on a small event', async () => {
    const res = await request(app)
      .post(`/api/events/${futureEventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2_147_483_647 });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('INSUFFICIENT_SEATS');

    const stored = await prisma.event.findUnique({ where: { id: futureEventId } });
    expect(stored!.seatsAvailable).toBe(10);
  });

  it('stores and returns fractional rupee price unitPrice 499.5 when ticketPricePaise is 49950', async () => {
    const fractionalEvent = await prisma.event.create({
      data: {
        eventCode: 'FRAC-01',
        name: 'Fractional Rupee Show',
        venue: 'Auditorium',
        category: 'concert',
        dateTime: futureDate,
        ticketPricePaise: 49950,
        seatsAvailable: 10,
      },
    });

    const res = await request(app)
      .post(`/api/events/${fractionalEvent.id}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });

    expect(res.status).toBe(201);
    expect(res.body.booking).toMatchObject({
      eventId: fractionalEvent.id,
      tickets: 2,
      unitPrice: 499.5,
      totalPrice: 999,
      status: 'confirmed',
    });

    const stored = await prisma.booking.findUnique({
      where: { id: res.body.booking.id },
    });
    expect(stored!.unitPricePaise).toBe(49950);
    expect(stored!.totalPricePaise).toBe(99900);
  });

  it('keeps original unitPrice and totalPrice in GET /api/bookings/me after PUT changes event ticketPrice', async () => {
    const firstRes = await request(app)
      .post(`/api/events/${futureEventId}/book`)
      .set('Authorization', `Bearer ${userToken}`)
      .send({ tickets: 2 });
    expect(firstRes.status).toBe(201);

    const updateRes = await request(app)
      .put(`/api/events/${futureEventId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ ticketPrice: 950 });
    expect(updateRes.status).toBe(200);

    const meRes = await request(app)
      .get('/api/bookings/me')
      .set('Authorization', `Bearer ${userToken}`);
    expect(meRes.status).toBe(200);

    const bookingItem = meRes.body.bookings.find(
      (b: { id: string }) => b.id === firstRes.body.booking.id,
    );
    expect(bookingItem).toMatchObject({
      id: firstRes.body.booking.id,
      tickets: 2,
      unitPrice: 500,
      totalPrice: 1000,
    });
  });
});
