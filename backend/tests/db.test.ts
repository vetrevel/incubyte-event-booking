import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { createPrisma, resolveSqliteDatabasePath } from '../src/lib/prisma';

interface DatabaseListRow {
  seq: number | bigint;
  name: string;
  file: string;
}

interface PersistenceCheckRow {
  id: number | bigint;
  label: string;
}

describe('Persistent SQLite Prisma configuration', () => {
  const clients: Array<{ $disconnect: () => Promise<void> }> = [];
  const tempDirs: string[] = [];

  afterEach(async () => {
    while (clients.length > 0) {
      const client = clients.pop();
      if (client) {
        await client.$disconnect();
      }
    }

    while (tempDirs.length > 0) {
      const dir = tempDirs.pop();
      if (dir && fs.existsSync(dir)) {
        fs.rmSync(dir, { recursive: true, force: true });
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

  it('strips query-string suffixes from relative and absolute file URLs', () => {
    const baseRelative = resolveSqliteDatabasePath('file:./dev.db');
    const queryRelative = resolveSqliteDatabasePath(
      'file:./dev.db?connection_limit=1',
    );
    expect(queryRelative).toBe(baseRelative);

    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'incubyte-sqlite-'));
    tempDirs.push(tempDir);
    const absDbPath = path.join(tempDir, 'query-test.db');

    const baseAbsolute = resolveSqliteDatabasePath(`file:${absDbPath}`);
    const queryAbsolute = resolveSqliteDatabasePath(
      `file:${absDbPath}?connection_limit=1`,
    );
    expect(queryAbsolute).toBe(baseAbsolute);
    expect(queryAbsolute).toBe(path.resolve(absDbPath));

    const fileUri = pathToFileURL(absDbPath).href;
    expect(resolveSqliteDatabasePath(`${fileUri}?connection_limit=1`)).toBe(
      path.resolve(absDbPath),
    );
  });

  it('handles absolute SQLite database paths without using process.cwd()', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'incubyte-sqlite-'));
    tempDirs.push(tempDir);
    const absDbPath = path.join(tempDir, 'abs-check.db');

    const resolved = resolveSqliteDatabasePath(`file:${absDbPath}`);
    expect(path.isAbsolute(resolved)).toBe(true);
    expect(resolved).toBe(path.resolve(absDbPath));
  });

  it('persists data written by one PrismaClient and reads it from a second client', async () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'incubyte-sqlite-'));
    tempDirs.push(tempDir);
    const dbPath = path.join(tempDir, 'persistence.db');
    const dbUrl = `file:${dbPath}`;

    const client1 = createPrisma(dbUrl);
    clients.push(client1);

    await client1.$executeRawUnsafe(
      'CREATE TABLE persistence_check (id INTEGER PRIMARY KEY, label TEXT NOT NULL);',
    );
    await client1.$executeRawUnsafe(
      "INSERT INTO persistence_check (id, label) VALUES (1, 'persisted-across-clients');",
    );
    await client1.$disconnect();

    const client2 = createPrisma(dbUrl);
    clients.push(client2);

    const rows = await client2.$queryRawUnsafe<PersistenceCheckRow[]>(
      'SELECT id, label FROM persistence_check WHERE id = 1;',
    );

    expect(fs.existsSync(dbPath)).toBe(true);
    expect(rows).toHaveLength(1);
    expect(Number(rows[0].id)).toBe(1);
    expect(rows[0].label).toBe('persisted-across-clients');

    await client2.$disconnect();
  });

  it('uses process.env.DATABASE_URL from .env.test for createPrisma() and never dev.db', async () => {
    expect(process.env.DATABASE_URL).toBe('file:./test.db');

    const prisma = createPrisma();
    clients.push(prisma);

    const rows = await prisma.$queryRawUnsafe<DatabaseListRow[]>(
      'PRAGMA database_list;',
    );
    const mainDb = rows.find((row) => row.name === 'main');
    const expectedTestDbPath = path.resolve(__dirname, '..', 'prisma', 'test.db');
    const devDbPath = path.resolve(__dirname, '..', 'prisma', 'dev.db');

    expect(mainDb).toBeDefined();
    expect(path.resolve(mainDb!.file)).toBe(expectedTestDbPath);
    expect(path.resolve(mainDb!.file)).not.toBe(devDbPath);
  });

  it('rejects in-memory SQLite URLs', () => {
    expect(() => createPrisma(':memory:')).toThrow(/in-memory/i);
    expect(() => createPrisma('file::memory:')).toThrow(/in-memory/i);
    expect(() => createPrisma('file::memory:?cache=shared')).toThrow(/in-memory/i);
    expect(() => createPrisma('file:memdb1?mode=memory&cache=shared')).toThrow(
      /in-memory/i,
    );
  });
});
