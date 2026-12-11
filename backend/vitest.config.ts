import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    globals: true,
    include: ['tests/**/*.test.ts'],
    setupFiles: ['./tests/setup.ts'],
    fileParallelism: false,
    // TODO(prisma-migrations): No Prisma migrations exist under backend/prisma/migrations/ yet.
    // Once the first real migration is created, add a globalSetup script that removes
    // backend/prisma/test.db (and -journal, -wal, -shm sidecars) and runs
    // `npx prisma migrate deploy` with DATABASE_URL="file:./test.db".
  },
});
