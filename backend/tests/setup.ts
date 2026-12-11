import path from 'node:path';
import dotenv from 'dotenv';

const envTestPath = path.resolve(__dirname, '..', '.env.test');

dotenv.config({
  path: envTestPath,
  override: true,
});

if (process.env.DATABASE_URL !== 'file:./test.db') {
  throw new Error(
    'Test setup requires DATABASE_URL in .env.test to be set to "file:./test.db".',
  );
}
