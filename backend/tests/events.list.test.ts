import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';

describe('Feature b — GET /api/events', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  let userToken = '';
  let adminToken = '';

  beforeEach(async () => {
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const user = await prisma.user.create({
      data: {
        name: 'Viewer User',
        email: 'list-user@example.com',
        passwordHash,
        role: 'USER',
      },
    });
    const admin = await prisma.user.create({
      data: {
        name: 'Viewer Admin',
        email: 'list-admin@example.com',
        passwordHash,
        role: 'ADMIN',
      },
    });

    userToken = signAuthToken({ id: user.id, email: user.email, role: 'USER' });
    adminToken = signAuthToken({
      id: admin.id,
      email: admin.email,
      role: 'ADMIN',
    });

    const now = Date.now();
    await prisma.event.createMany({
      data: [
        {
          eventCode: 'PAST-01',
          name: 'Past Concert',
          venue: 'Old Hall',
          category: 'concert',
          dateTime: new Date(now - 60 * 60 * 1000),
          ticketPricePaise: 15000,
          seatsAvailable: 40,
        },
        {
          eventCode: 'UP-LATE',
          name: 'Later Event',
          venue: 'Main Arena',
          category: 'conference',
          dateTime: new Date(now + 48 * 60 * 60 * 1000),
          ticketPricePaise: 99950,
          seatsAvailable: 80,
        },
        {
          eventCode: 'UP-SOON',
          name: 'Sooner Event',
          venue: 'Side Stage',
          category: 'theatre',
          dateTime: new Date(now + 24 * 60 * 60 * 1000),
          ticketPricePaise: 25000,
          seatsAvailable: 20,
        },
      ],
    });
  });

  afterAll(async () => {
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  it('returns 401 when unauthenticated', async () => {
    const res = await request(app).get('/api/events');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns only upcoming events ordered by dateTime ascending for regular USER', async () => {
    const res = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${userToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(2);
    expect(res.body.events.map((e: { eventCode: string }) => e.eventCode)).toEqual([
      'UP-SOON',
      'UP-LATE',
    ]);
    expect(res.body.events[0]).toMatchObject({
      eventCode: 'UP-SOON',
      ticketPrice: 250,
    });
    expect(res.body.events[1]).toMatchObject({
      eventCode: 'UP-LATE',
      ticketPrice: 999.5,
    });
    expect(res.body.events[0]).not.toHaveProperty('ticketPricePaise');
  });

  it('allows ADMIN to view upcoming events as well', async () => {
    const res = await request(app)
      .get('/api/events')
      .set('Authorization', `Bearer ${adminToken}`);

    expect(res.status).toBe(200);
    expect(res.body.events).toHaveLength(2);
  });
});
