import bcrypt from 'bcrypt';
import { afterAll, afterEach, beforeEach, describe, expect, it } from 'vitest';
import { seedAdmin } from '../prisma/seed';
import { createPrisma } from '../src/lib/prisma';

describe('Feature E — Admin seed script', () => {
  const prisma = createPrisma();
  const originalEmail = process.env.ADMIN_EMAIL;
  const originalPassword = process.env.ADMIN_PASSWORD;

  beforeEach(async () => {
    process.env.ADMIN_EMAIL = originalEmail ?? 'test-admin@example.com';
    process.env.ADMIN_PASSWORD = originalPassword ?? 'TestAdminPassword123!';
    await prisma.user.deleteMany();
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
    await prisma.user.deleteMany();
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
});
