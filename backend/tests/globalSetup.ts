import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

export default function globalSetup(): void {
  const backendDir = path.resolve(__dirname, '..');
  const prismaDir = path.join(backendDir, 'prisma');
  const testDbPath = path.join(prismaDir, 'test.db');
  const sidecars = ['', '-journal', '-wal', '-shm'];

  for (const suffix of sidecars) {
    const target = `${testDbPath}${suffix}`;
    if (fs.existsSync(target)) {
      fs.rmSync(target, { force: true });
    }
  }

  const testDatabaseUrl = 'file:./test.db';
  if (testDatabaseUrl.includes('dev.db')) {
    throw new Error('Refusing to run test migrations against dev.db.');
  }

  const prismaCliPath = path.join(
    backendDir,
    'node_modules',
    'prisma',
    'build',
    'index.js',
  );

  execFileSync(process.execPath, [prismaCliPath, 'migrate', 'deploy'], {
    cwd: backendDir,
    env: {
      ...process.env,
      NODE_ENV: 'test',
      DATABASE_URL: testDatabaseUrl,
    },
    stdio: 'pipe',
    encoding: 'utf8',
  });
}
