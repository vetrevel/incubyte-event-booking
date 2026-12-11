import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';
import { resetDb } from './helpers/resetDb';

describe('Feature e — DELETE /api/events/:id', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  let adminToken = '';
  let userToken = '';
  let userId = '';
  let eventId = '';

  beforeEach(async () => {
    await resetDb(prisma);

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const admin = await prisma.user.create({
      data: {
        name: 'Delete Admin',
        email: 'delete-admin@example.com',
        passwordHash,
        role: 'ADMIN',
      },
    });
    const user = await prisma.user.create({
      data: {
        name: 'Delete User',
        email: 'delete-user@example.com',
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

    const created = await prisma.event.create({
      data: {
        eventCode: 'DEL-001',
        name: 'Removable Event',
        venue: 'Test Venue',
        category: 'theatre',
        dateTime: new Date('2030-10-01T18:00:00.000+05:30'),
        ticketPricePaise: 20000,
        seatsAvailable: 60,
      },
    });
    eventId = created.id;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app).delete(`/api/events/${eventId}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 403 when a regular USER tries to delete an event', async () => {
    const res = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');

    const stillExists = await prisma.event.findUnique({ where: { id: eventId } });
    expect(stillExists).not.toBeNull();
  });

  it('deletes the event and returns 204 as ADMIN', async () => {
    const res = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(204);
    expect(res.text).toBe('');

    const deleted = await prisma.event.findUnique({ where: { id: eventId } });
    expect(deleted).toBeNull();
  });

  it('returns 404 when deleting a non-existent event id', async () => {
    const res = await request(app)
      .delete('/api/events/00000000-0000-0000-0000-000000000000')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });

  it('returns 404 NOT_FOUND with standard error shape for a non-UUID event id', async () => {
    const res = await request(app)
      .delete('/api/events/not-a-valid-uuid')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(404);
    expect(res.body).toEqual({
      error: {
        code: 'NOT_FOUND',
        message: expect.any(String),
      },
    });
  });

  it('returns 409 EVENT_HAS_BOOKINGS when event has a confirmed booking and leaves records unchanged', async () => {
    const booking = await prisma.booking.create({
      data: {
        userId,
        eventId,
        tickets: 2,
        unitPricePaise: 20000,
        totalPricePaise: 40000,
        status: 'confirmed',
      },
    });

    const res = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'EVENT_HAS_BOOKINGS',
      message: expect.any(String),
    });

    const remainingEvent = await prisma.event.findUnique({ where: { id: eventId } });
    const remainingBooking = await prisma.booking.findUnique({
      where: { id: booking.id },
    });
    expect(remainingEvent).not.toBeNull();
    expect(remainingBooking).toMatchObject({ id: booking.id, status: 'confirmed' });
  });

  it('returns 409 EVENT_HAS_BOOKINGS when event has a cancelled booking and leaves records unchanged', async () => {
    const booking = await prisma.booking.create({
      data: {
        userId,
        eventId,
        tickets: 1,
        unitPricePaise: 20000,
        totalPricePaise: 20000,
        status: 'cancelled',
        cancelledAt: new Date(),
      },
    });

    const res = await request(app)
      .delete(`/api/events/${eventId}`)
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(409);
    expect(res.body.error).toMatchObject({
      code: 'EVENT_HAS_BOOKINGS',
      message: expect.any(String),
    });

    const remainingEvent = await prisma.event.findUnique({ where: { id: eventId } });
    const remainingBooking = await prisma.booking.findUnique({
      where: { id: booking.id },
    });
    expect(remainingEvent).not.toBeNull();
    expect(remainingBooking).toMatchObject({ id: booking.id, status: 'cancelled' });
  });

  it('maps database P2003 foreign-key constraint failure to 409 EVENT_HAS_BOOKINGS', async () => {
    const booking = await prisma.booking.create({
      data: {
        userId,
        eventId,
        tickets: 1,
        unitPricePaise: 20000,
        totalPricePaise: 20000,
        status: 'confirmed',
      },
    });

    const localPrisma = createPrisma();
    const localApp = createApp(localPrisma);
    vi.spyOn(localPrisma.booking, 'findFirst').mockResolvedValueOnce(null);

    try {
      const res = await request(localApp)
        .delete(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${adminToken}`);

      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({
        code: 'EVENT_HAS_BOOKINGS',
        message: expect.any(String),
      });

      const remainingEvent = await prisma.event.findUnique({
        where: { id: eventId },
      });
      const remainingBooking = await prisma.booking.findUnique({
        where: { id: booking.id },
      });
      expect(remainingEvent).not.toBeNull();
      expect(remainingBooking).not.toBeNull();
    } finally {
      await localPrisma.$disconnect();
    }
  });
});
