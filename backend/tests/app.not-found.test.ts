import request from 'supertest';
import { afterAll, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';

describe('Step C.1 — Unknown API route JSON 404 handling', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  afterAll(async () => {
    await prisma.$disconnect();
  });

  it('returns JSON 404 with standard error shape for GET /api/does-not-exist', async () => {
    const res = await request(app).get('/api/does-not-exist');

    expect(res.status).toBe(404);
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(res.body.error).toMatchObject({
      code: 'NOT_FOUND',
      message: expect.any(String),
    });
    expect(res.body.error.message.trim().length).toBeGreaterThan(0);
  });
});
