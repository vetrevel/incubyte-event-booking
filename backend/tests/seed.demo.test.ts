import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  DEMO_EVENT_SPECS,
  DEMO_USER_EMAIL,
  DEMO_USER_PASSWORD,
  seedDemo,
} from '../prisma/seedDemo';
import { createPrisma } from '../src/lib/prisma';
import { resetDb } from './helpers/resetDb';

describe('Feature G1 — Demo data seed script (seed:demo)', () => {
  const prisma = createPrisma();
  const originalNodeEnv = process.env.NODE_ENV;

  beforeEach(async () => {
    process.env.NODE_ENV = 'test';
    await resetDb(prisma);
  });

  afterEach(() => {
    if (originalNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('creates 6-8 upcoming events across concert, conference, sports, and theatre with varied prices (including 0) and seats (including sold-out and few-left), plus 1 demo user and 2 bookings', async () => {
    const beforeMs = Date.now();
    await seedDemo(prisma);

    const events = await prisma.event.findMany({
      orderBy: { dateTime: 'asc' },
    });
    expect(events.length).toBeGreaterThanOrEqual(6);
    expect(events.length).toBeLessThanOrEqual(8);

    const categories = new Set(events.map((e) => e.category));
    expect(categories).toEqual(
      new Set(['concert', 'conference', 'sports', 'theatre']),
    );

    expect(events.some((e) => e.ticketPricePaise === 0)).toBe(true);
    expect(events.some((e) => e.seatsAvailable === 0)).toBe(true);
    expect(
      events.some((e) => e.seatsAvailable > 0 && e.seatsAvailable <= 5),
    ).toBe(true);

    for (const event of events) {
      expect(event.dateTime.getTime()).toBeGreaterThan(beforeMs);
    }

    const demoUsers = await prisma.user.findMany({
      where: { email: DEMO_USER_EMAIL },
    });
    expect(demoUsers).toHaveLength(1);
    expect(demoUsers[0].role).toBe('USER');
    await expect(
      bcrypt.compare(DEMO_USER_PASSWORD, demoUsers[0].passwordHash),
    ).resolves.toBe(true);

    const bookings = await prisma.booking.findMany({
      where: { userId: demoUsers[0].id },
    });
    expect(bookings).toHaveLength(2);
    expect(bookings.every((b) => b.status === 'confirmed')).toBe(true);

    const adminCount = await prisma.user.count({ where: { role: 'ADMIN' } });
    expect(adminCount).toBe(0);
  });

  it('is idempotent on repeated runs and preserves seat/booking consistency', async () => {
    await seedDemo(prisma);
    await seedDemo(prisma);

    const events = await prisma.event.findMany();
    expect(events).toHaveLength(DEMO_EVENT_SPECS.length);

    const demoUsers = await prisma.user.findMany({
      where: { email: DEMO_USER_EMAIL },
    });
    expect(demoUsers).toHaveLength(1);

    const bookings = await prisma.booking.findMany({
      where: { userId: demoUsers[0].id },
      include: { event: true },
    });
    expect(bookings).toHaveLength(2);

    const nowMs = Date.now();
    for (const spec of DEMO_EVENT_SPECS) {
      const event = events.find((e) => e.eventCode === spec.eventCode);
      expect(event).toBeDefined();
      expect(event!.dateTime.getTime()).toBeGreaterThan(nowMs);

      const confirmedAgg = await prisma.booking.aggregate({
        where: { eventId: event!.id, status: 'confirmed' },
        _sum: { tickets: true },
      });
      const confirmedTickets = confirmedAgg._sum.tickets ?? 0;
      expect(event!.seatsAvailable + confirmedTickets).toBeLessThanOrEqual(
        spec.startingCapacity,
      );
      expect(event!.seatsAvailable + confirmedTickets).toBe(
        spec.startingCapacity,
      );
    }
  });

  it('refuses to run when NODE_ENV is production', async () => {
    process.env.NODE_ENV = 'production';
    await expect(seedDemo(prisma)).rejects.toThrow(/production/i);

    const eventCount = await prisma.event.count();
    const userCount = await prisma.user.count();
    expect(eventCount).toBe(0);
    expect(userCount).toBe(0);
  });

  it('runs cleanly via npm run seed:demo and exposes script in package.json', async () => {
    const backendDir = path.resolve(__dirname, '..');
    const pkgJson = JSON.parse(
      fs.readFileSync(path.join(backendDir, 'package.json'), 'utf8'),
    ) as { scripts?: Record<string, string> };

    expect(pkgJson.scripts?.['seed:demo']).toBe('tsx prisma/seedDemo.ts');

    const command = process.platform === 'win32' ? 'cmd.exe' : 'npm';
    const args =
      process.platform === 'win32'
        ? ['/d', '/s', '/c', 'npm.cmd', 'run', 'seed:demo']
        : ['run', 'seed:demo'];

    execFileSync(command, args, {
      cwd: backendDir,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        DATABASE_URL: 'file:./test.db',
      },
      stdio: 'pipe',
      encoding: 'utf8',
    });

    const events = await prisma.event.findMany();
    expect(events).toHaveLength(DEMO_EVENT_SPECS.length);
  });
});
