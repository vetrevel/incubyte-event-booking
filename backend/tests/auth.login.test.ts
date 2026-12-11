import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { verifyAuthToken } from '../src/utils/jwt';
import { resetDb } from './helpers/resetDb';

describe('Feature B — POST /api/auth/login', () => {
  const prisma = createPrisma();
  const app = createApp(prisma);

  beforeEach(async () => {
    await resetDb(prisma);
    const passwordHash = await bcrypt.hash('ValidPass123!', 10);
    await prisma.user.create({
      data: {
        name: 'Login User',
        email: 'login@example.com',
        passwordHash,
        role: 'USER',
      },
    });
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('logs in with valid credentials (normalized email) and returns 200 with JWT and user', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: '  LOGIN@Example.COM ',
      password: 'ValidPass123!',
    });

    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    const decoded = verifyAuthToken(res.body.token);
    expect(decoded.email).toBe('login@example.com');
    expect(decoded.role).toBe('USER');
    expect(res.body.user).toMatchObject({
      name: 'Login User',
      email: 'login@example.com',
      role: 'USER',
    });
  });

  it('returns 401 for an incorrect password', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'WrongPassword123!',
    });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject({
      code: 'UNAUTHORIZED',
      message: expect.any(String),
    });
  });

  it('returns 401 for an unknown email', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'ValidPass123!',
    });

    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject({
      code: 'UNAUTHORIZED',
      message: expect.any(String),
    });
  });

  it('returns the exact same public error response for unknown email and wrong password', async () => {
    const wrongPasswordRes = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'WrongPassword123!',
    });
    const unknownEmailRes = await request(app).post('/api/auth/login').send({
      email: 'nobody@example.com',
      password: 'ValidPass123!',
    });

    expect(wrongPasswordRes.status).toBe(401);
    expect(unknownEmailRes.status).toBe(401);
    expect(unknownEmailRes.body).toEqual(wrongPasswordRes.body);
  });

  it('returns 400 when credentials are missing', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: expect.any(String),
    });
  });

  it('returns 400 for an invalid email format', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'not-valid-email',
      password: 'ValidPass123!',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: expect.any(String),
    });
  });

  it('never exposes passwordHash or password in the login response', async () => {
    const res = await request(app).post('/api/auth/login').send({
      email: 'login@example.com',
      password: 'ValidPass123!',
    });

    expect(res.status).toBe(200);
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(res.body.user).not.toHaveProperty('password');
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain('ValidPass123!');
  });
});
