import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { createPrisma } from '../src/lib/prisma';

interface DatabaseListRow {
  seq: number | bigint;
  name: string;
  file: string;
}

describe('Persistent SQLite Prisma configuration', () => {
  const clients: Array<{ $disconnect: () => Promise<void> }> = [];

  afterEach(async () => {
    while (clients.length > 0) {
      const client = clients.pop();
      if (client) {
        await client.$disconnect();
      }
    }
  });

  it('connects to a persistent file-backed SQLite database (not in-memory)', async () => {
    const prisma = createPrisma('file:./test.db');
    clients.push(prisma);

    const rows = await prisma.$queryRawUnsafe<DatabaseListRow[]>(
      'PRAGMA database_list;',
    );
    const mainDb = rows.find((row) => row.name === 'main');

    expect(mainDb).toBeDefined();
    expect(mainDb!.file).toBeTruthy();
    expect(mainDb!.file).not.toBe(':memory:');
    expect(path.isAbsolute(mainDb!.file)).toBe(true);
  });

  it('resolves relative URL file:./test.db to backend/prisma/test.db', async () => {
    const prisma = createPrisma('file:./test.db');
    clients.push(prisma);

    const rows = await prisma.$queryRawUnsafe<DatabaseListRow[]>(
      'PRAGMA database_list;',
    );
    const mainDb = rows.find((row) => row.name === 'main');
    const expectedPath = path.resolve(__dirname, '..', 'prisma', 'test.db');

    expect(mainDb).toBeDefined();
    expect(mainDb!.file).not.toBe('');
    expect(mainDb!.file).not.toBe(':memory:');
    expect(path.resolve(mainDb!.file)).toBe(expectedPath);
  });
});
