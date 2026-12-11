import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaBetterSQLite3 } from '@prisma/adapter-better-sqlite3';
import { PrismaClient } from '@prisma/client';

function resolvePrismaDir(): string {
  let current = __dirname;
  while (true) {
    if (fs.existsSync(path.join(current, 'prisma', 'schema.prisma'))) {
      return path.join(current, 'prisma');
    }
    const parent = path.dirname(current);
    if (parent === current) {
      return path.resolve(__dirname, '..', '..', 'prisma');
    }
    current = parent;
  }
}

export function resolveSqliteDatabasePath(databaseUrl?: string): string {
  const rawUrl = databaseUrl ?? process.env.DATABASE_URL;
  if (!rawUrl || rawUrl.trim() === '') {
    throw new Error('DATABASE_URL is required to initialize Prisma.');
  }

  const trimmedUrl = rawUrl.trim();
  if (trimmedUrl === ':memory:' || trimmedUrl === 'file::memory:') {
    throw new Error('In-memory SQLite databases are not permitted.');
  }

  let filePath: string;
  if (trimmedUrl.startsWith('file:///')) {
    filePath = fileURLToPath(trimmedUrl);
  } else if (trimmedUrl.startsWith('file:')) {
    filePath = trimmedUrl.slice('file:'.length);
  } else {
    filePath = trimmedUrl;
  }

  if (path.isAbsolute(filePath)) {
    return path.resolve(filePath);
  }

  return path.resolve(resolvePrismaDir(), filePath);
}

export function createPrisma(url?: string): PrismaClient {
  const resolvedPath = resolveSqliteDatabasePath(url);
  const adapter = new PrismaBetterSQLite3({ url: resolvedPath });
  return new PrismaClient({ adapter });
}
