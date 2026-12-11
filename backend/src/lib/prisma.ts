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

function assertPersistentSqliteTarget(targetPath: string, queryString = ''): void {
  const normalizedTarget = targetPath.trim().toLowerCase();
  if (normalizedTarget === ':memory:') {
    throw new Error('In-memory SQLite databases are not permitted.');
  }

  if (queryString !== '') {
    const params = new URLSearchParams(queryString);
    if (params.get('mode')?.toLowerCase() === 'memory') {
      throw new Error('In-memory SQLite databases are not permitted.');
    }
  }
}

export function resolveSqliteDatabasePath(databaseUrl?: string): string {
  const rawUrl = databaseUrl ?? process.env.DATABASE_URL;
  if (!rawUrl || rawUrl.trim() === '') {
    throw new Error('DATABASE_URL is required to initialize Prisma.');
  }

  const trimmedUrl = rawUrl.trim();
  let filePath: string;

  if (trimmedUrl.startsWith('file:///')) {
    const parsed = new URL(trimmedUrl);
    assertPersistentSqliteTarget(parsed.pathname, parsed.search.slice(1));
    filePath = fileURLToPath(parsed);
  } else if (trimmedUrl.startsWith('file:')) {
    const withoutScheme = trimmedUrl.slice('file:'.length);
    const queryIndex = withoutScheme.indexOf('?');
    const pathPart =
      queryIndex >= 0 ? withoutScheme.slice(0, queryIndex) : withoutScheme;
    const queryPart =
      queryIndex >= 0 ? withoutScheme.slice(queryIndex + 1) : '';

    assertPersistentSqliteTarget(pathPart, queryPart);
    filePath = pathPart;
  } else {
    assertPersistentSqliteTarget(trimmedUrl);
    filePath = trimmedUrl;
  }

  if (!filePath || filePath.trim() === '') {
    throw new Error('DATABASE_URL must specify a persistent SQLite file path.');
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
