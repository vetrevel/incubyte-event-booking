import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import bcrypt from 'bcrypt';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { seedAdmin } from '../prisma/seed';
import { createPrisma } from '../src/lib/prisma';
import { resetDb } from './helpers/resetDb';

describe('Feature E — Admin seed script', () => {
  const prisma = createPrisma();
  const originalEmail = process.env.ADMIN_EMAIL;
  const originalPassword = process.env.ADMIN_PASSWORD;

  beforeEach(async () => {
    process.env.ADMIN_EMAIL = originalEmail ?? 'test-admin@example.com';
    process.env.ADMIN_PASSWORD = originalPassword ?? 'TestAdminPassword123!';
    await resetDb(prisma);
  });

  afterEach(() => {
    if (originalEmail === undefined) {
      delete process.env.ADMIN_EMAIL;
    } else {
      process.env.ADMIN_EMAIL = originalEmail;
    }

    if (originalPassword === undefined) {
      delete process.env.ADMIN_PASSWORD;
    } else {
      process.env.ADMIN_PASSWORD = originalPassword;
    }
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('creates an admin user from environment variables with normalized email', async () => {
    process.env.ADMIN_EMAIL = '  Admin.Seed@Example.COM  ';
    process.env.ADMIN_PASSWORD = 'SeedAdminPassword123!';

    await seedAdmin(prisma);

    const admin = await prisma.user.findUnique({
      where: { email: 'admin.seed@example.com' },
    });
    expect(admin).not.toBeNull();
    expect(admin!.role).toBe('ADMIN');
  });

  it('stores a bcrypt-hashed password rather than plaintext', async () => {
    const rawPassword = 'SeedAdminPassword123!';
    process.env.ADMIN_EMAIL = 'admin-hash@example.com';
    process.env.ADMIN_PASSWORD = rawPassword;

    await seedAdmin(prisma);

    const admin = await prisma.user.findUnique({
      where: { email: 'admin-hash@example.com' },
    });
    expect(admin).not.toBeNull();
    expect(admin!.passwordHash).not.toBe(rawPassword);
    expect(admin!.passwordHash.startsWith('$2')).toBe(true);
    await expect(
      bcrypt.compare(rawPassword, admin!.passwordHash),
    ).resolves.toBe(true);
  });

  it('is idempotent and handles an existing admin safely without duplicates', async () => {
    process.env.ADMIN_EMAIL = 'idempotent-admin@example.com';
    process.env.ADMIN_PASSWORD = 'SeedAdminPassword123!';

    await seedAdmin(prisma);
    await seedAdmin(prisma);

    const admins = await prisma.user.findMany({
      where: { email: 'idempotent-admin@example.com' },
    });
    expect(admins).toHaveLength(1);
    expect(admins[0].role).toBe('ADMIN');
  });

  it('fails clearly without exposing secrets when required env vars are missing', async () => {
    delete process.env.ADMIN_EMAIL;

    await expect(seedAdmin(prisma)).rejects.toThrow(/ADMIN_EMAIL/);

    process.env.ADMIN_EMAIL = 'admin@example.com';
    delete process.env.ADMIN_PASSWORD;

    let caughtError: unknown;
    try {
      await seedAdmin(prisma);
    } catch (error) {
      caughtError = error;
    }

    expect(caughtError).toBeInstanceOf(Error);
    expect((caughtError as Error).message).toMatch(/ADMIN_PASSWORD/);
  });

  it('promotes an existing USER with ADMIN_EMAIL to ADMIN without resetting its password', async () => {
    const originalUserPassword = 'OriginalUserPass123!';
    const originalHash = await bcrypt.hash(originalUserPassword, 10);

    await prisma.user.create({
      data: {
        name: 'Regular User',
        email: 'promote-me@example.com',
        passwordHash: originalHash,
        role: 'USER',
      },
    });

    process.env.ADMIN_EMAIL = '  Promote-Me@Example.com ';
    process.env.ADMIN_PASSWORD = 'DifferentSeedPassword999!';

    await seedAdmin(prisma);

    const users = await prisma.user.findMany({
      where: { email: 'promote-me@example.com' },
    });
    expect(users).toHaveLength(1);
    expect(users[0].role).toBe('ADMIN');
    await expect(
      bcrypt.compare(originalUserPassword, users[0].passwordHash),
    ).resolves.toBe(true);
    await expect(
      bcrypt.compare('DifferentSeedPassword999!', users[0].passwordHash),
    ).resolves.toBe(false);
  });

  it('runs the admin seed via npm run seed and configures prisma.seed in package.json', async () => {
    const backendDir = path.resolve(__dirname, '..');
    const command = process.platform === 'win32' ? 'cmd.exe' : 'npm';
    const args =
      process.platform === 'win32'
        ? ['/d', '/s', '/c', 'npm.cmd', 'run', 'seed']
        : ['run', 'seed'];

    execFileSync(command, args, {
      cwd: backendDir,
      env: {
        ...process.env,
        NODE_ENV: 'test',
        DATABASE_URL: 'file:./test.db',
        ADMIN_EMAIL: 'npm-seed-admin@example.com',
        ADMIN_PASSWORD: 'NpmSeedPassword123!',
      },
      stdio: 'pipe',
      encoding: 'utf8',
    });

    const pkgJson = JSON.parse(
      fs.readFileSync(path.join(backendDir, 'package.json'), 'utf8'),
    ) as {
      scripts?: Record<string, string>;
      prisma?: { seed?: string };
    };

    expect(pkgJson.scripts?.seed).toBe('tsx prisma/seed.ts');
    expect(pkgJson.prisma?.seed).toBe('tsx prisma/seed.ts');

    const seeded = await prisma.user.findUnique({
      where: { email: 'npm-seed-admin@example.com' },
    });
    expect(seeded).not.toBeNull();
    expect(seeded!.role).toBe('ADMIN');
    await expect(
      bcrypt.compare('NpmSeedPassword123!', seeded!.passwordHash),
    ).resolves.toBe(true);
  });
});
