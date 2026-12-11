import { Prisma } from '@prisma/client';
import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { signAuthToken } from '../src/utils/jwt';

describe('Step C.1 — Deterministic Prisma P2002 unique-constraint handling', () => {
  const prisma = createPrisma();

  let adminToken = '';

  const futureDate = new Date('2030-11-01T18:00:00.000+05:30');

  beforeEach(async () => {
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();

    const passwordHash = await bcrypt.hash('Password123!', 10);
    const admin = await prisma.user.create({
      data: {
        name: 'P2002 Admin',
        email: 'p2002-admin@example.com',
        passwordHash,
        role: 'ADMIN',
      },
    });

    adminToken = signAuthToken({
      id: admin.id,
      email: admin.email,
      role: 'ADMIN',
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  afterAll(async () => {
    await prisma.event.deleteMany();
    await prisma.user.deleteMany();
    await prisma.$disconnect();
  });

  it('maps direct SQLite unique-constraint violation to PrismaClientKnownRequestError P2002', async () => {
    await prisma.event.create({
      data: {
        eventCode: 'DIRECT-P2002',
        name: 'First Direct Event',
        venue: 'Hall One',
        category: 'concert',
        dateTime: futureDate,
        ticketPricePaise: 50000,
        seatsAvailable: 100,
      },
    });

    let caughtError: unknown;
    try {
      await prisma.event.create({
        data: {
          eventCode: 'DIRECT-P2002',
          name: 'Second Direct Event',
          venue: 'Hall Two',
          category: 'concert',
          dateTime: futureDate,
          ticketPricePaise: 50000,
          seatsAvailable: 100,
        },
      });
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(Prisma.PrismaClientKnownRequestError);
    expect((caughtError as Prisma.PrismaClientKnownRequestError).code).toBe(
      'P2002',
    );
  });

  it('returns 409 CONFLICT when POST /api/events hits real database P2002 after pre-check is bypassed', async () => {
    await prisma.event.create({
      data: {
        eventCode: 'POST-P2002',
        name: 'Existing Event',
        venue: 'Main Arena',
        category: 'conference',
        dateTime: futureDate,
        ticketPricePaise: 25000,
        seatsAvailable: 50,
      },
    });

    const testPrisma = createPrisma();
    const app = createApp(testPrisma);
    const findUniqueSpy = vi
      .spyOn(testPrisma.event, 'findUnique')
      .mockResolvedValueOnce(null);

    try {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${adminToken}`)
        .send({
          eventCode: 'POST-P2002',
          name: 'Colliding Event',
          venue: 'Main Arena',
          category: 'conference',
          dateTime: futureDate.toISOString(),
          ticketPrice: 250,
          seatsAvailable: 50,
        });

      expect(findUniqueSpy).toHaveBeenCalledTimes(1);
      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({
        code: 'CONFLICT',
        message: expect.stringMatching(/eventCode/i),
      });
    } finally {
      await testPrisma.$disconnect();
    }
  });

  it('returns 409 CONFLICT when PUT /api/events/:id hits real database P2002 after eventCode pre-check is bypassed', async () => {
    const eventA = await prisma.event.create({
      data: {
        eventCode: 'PUT-CODE-A',
        name: 'Event A',
        venue: 'Venue A',
        category: 'theatre',
        dateTime: futureDate,
        ticketPricePaise: 30000,
        seatsAvailable: 40,
      },
    });
    await prisma.event.create({
      data: {
        eventCode: 'PUT-CODE-B',
        name: 'Event B',
        venue: 'Venue B',
        category: 'theatre',
        dateTime: futureDate,
        ticketPricePaise: 40000,
        seatsAvailable: 60,
      },
    });

    const testPrisma = createPrisma();
    const app = createApp(testPrisma);
    const findUniqueSpy = vi
      .spyOn(testPrisma.event, 'findUnique')
      .mockImplementation(((args: Prisma.EventFindUniqueArgs) => {
        if ('eventCode' in args.where && args.where.eventCode !== undefined) {
          return Promise.resolve(null) as ReturnType<
            typeof testPrisma.event.findUnique
          >;
        }
        return prisma.event.findUnique(args);
      }) as unknown as typeof testPrisma.event.findUnique);

    try {
      const res = await request(app)
        .put(`/api/events/${eventA.id}`)
        .set('Authorization', `Bearer ${adminToken}`)
        .send({ eventCode: 'PUT-CODE-B' });

      expect(findUniqueSpy).toHaveBeenCalledTimes(2);
      expect(res.status).toBe(409);
      expect(res.body.error).toMatchObject({
        code: 'CONFLICT',
        message: expect.stringMatching(/eventCode/i),
      });
    } finally {
      await testPrisma.$disconnect();
    }
  });
});
