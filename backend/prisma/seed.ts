import { PrismaClient, Role } from '@prisma/client';
import bcrypt from 'bcrypt';
import { getSeedConfig } from '../src/config/env';
import { createPrisma } from '../src/lib/prisma';
import { BCRYPT_SALT_ROUNDS } from '../src/services/auth.service';

export async function seedAdmin(prisma: PrismaClient): Promise<void> {
  const { adminEmail, adminPassword } = getSeedConfig();
  const normalizedEmail = adminEmail.trim().toLowerCase();
  const passwordHash = await bcrypt.hash(adminPassword, BCRYPT_SALT_ROUNDS);

  await prisma.user.upsert({
    where: { email: normalizedEmail },
    // Promote an existing USER to ADMIN without resetting its password.
    update: {
      role: Role.ADMIN,
    },
    create: {
      name: 'Admin',
      email: normalizedEmail,
      passwordHash,
      role: Role.ADMIN,
    },
  });
}

async function runCli(): Promise<void> {
  await import('dotenv/config');
  const prisma = createPrisma();
  try {
    await seedAdmin(prisma);
    console.log('Admin seed completed.');
  } finally {
    await prisma.$disconnect();
  }
}

if (require.main === module) {
  runCli().catch((error: unknown) => {
    const safeMessage =
      error instanceof Error ? error.message : 'Admin seed failed';
    console.error('[SeedError]', safeMessage);
    process.exit(1);
  });
}
