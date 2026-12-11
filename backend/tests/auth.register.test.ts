import bcrypt from 'bcrypt';
import request from 'supertest';
import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app';
import { createPrisma } from '../src/lib/prisma';
import { resetDb } from './helpers/resetDb';

describe('Feature A — POST /api/auth/register', () => {
  const prisma = createPrisma();
  const app = createApp();

  beforeEach(async () => {
    await resetDb(prisma);
  });

  afterAll(async () => {
    await resetDb(prisma);
    await prisma.$disconnect();
  });

  it('registers a new user and returns 201 with token and user', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Alice Johnson',
      email: 'alice@example.com',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.token.length).toBeGreaterThan(20);
    expect(res.body.user).toMatchObject({
      name: 'Alice Johnson',
      email: 'alice@example.com',
      role: 'USER',
    });
    expect(typeof res.body.user.id).toBe('string');
  });

  it('hashes the password with bcrypt before storing in the database', async () => {
    const rawPassword = 'StrongPassword123!';
    const res = await request(app).post('/api/auth/register').send({
      name: 'Bob Hash',
      email: 'bob@example.com',
      password: rawPassword,
    });

    expect(res.status).toBe(201);

    const stored = await prisma.user.findUnique({
      where: { email: 'bob@example.com' },
    });
    expect(stored).not.toBeNull();
    expect(stored!.passwordHash).not.toBe(rawPassword);
    expect(stored!.passwordHash.startsWith('$2')).toBe(true);
    await expect(
      bcrypt.compare(rawPassword, stored!.passwordHash),
    ).resolves.toBe(true);
  });

  it('never returns passwordHash or password in the response', async () => {
    const rawPassword = 'SecretPassword123!';
    const res = await request(app).post('/api/auth/register').send({
      name: 'Carol Safe',
      email: 'carol@example.com',
      password: rawPassword,
    });

    expect(res.status).toBe(201);
    expect(res.body.user).not.toHaveProperty('passwordHash');
    expect(res.body.user).not.toHaveProperty('password');
    const serialized = JSON.stringify(res.body);
    expect(serialized).not.toContain('passwordHash');
    expect(serialized).not.toContain(rawPassword);
  });

  it('normalizes email by trimming whitespace and lowercasing', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Dana Norm',
      email: '  Dana.Norm@Example.COM  ',
      password: 'Password123!',
    });

    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe('dana.norm@example.com');

    const stored = await prisma.user.findUnique({
      where: { email: 'dana.norm@example.com' },
    });
    expect(stored).not.toBeNull();
  });

  it('returns 409 when registering a duplicate email (case-insensitive)', async () => {
    await request(app).post('/api/auth/register').send({
      name: 'First User',
      email: 'dup@example.com',
      password: 'Password123!',
    });

    const duplicateRes = await request(app).post('/api/auth/register').send({
      name: 'Second User',
      email: '  DUP@Example.com ',
      password: 'Password456!',
    });

    expect(duplicateRes.status).toBe(409);
    expect(duplicateRes.body.error).toMatchObject({
      code: expect.any(String),
      message: expect.any(String),
    });
  });

  it('returns 400 for an invalid email address', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Invalid Email',
      email: 'not-an-email',
      password: 'Password123!',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: expect.any(String),
    });
  });

  it('returns 400 when password is shorter than 8 characters', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Short Pass',
      email: 'short@example.com',
      password: 'short7',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: expect.any(String),
    });
  });

  it('returns 400 when required fields are missing', async () => {
    const res = await request(app).post('/api/auth/register').send({
      email: 'missing@example.com',
    });

    expect(res.status).toBe(400);
    expect(res.body.error).toMatchObject({
      code: 'VALIDATION_ERROR',
      message: expect.any(String),
    });
  });

  it('ignores client-supplied role: ADMIN and always creates a USER', async () => {
    const res = await request(app).post('/api/auth/register').send({
      name: 'Escalation Attempt',
      email: 'attacker@example.com',
      password: 'Password123!',
      role: 'ADMIN',
      isAdmin: true,
    });

    expect(res.status).toBe(201);
    expect(res.body.user.role).toBe('USER');

    const stored = await prisma.user.findUnique({
      where: { email: 'attacker@example.com' },
    });
    expect(stored?.role).toBe('USER');
  });
});
