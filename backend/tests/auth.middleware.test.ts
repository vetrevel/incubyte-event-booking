import express, { Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { getAuthConfig } from '../src/config/env';
import { authenticate } from '../src/middleware/auth.middleware';
import { errorHandler } from '../src/middleware/error.middleware';
import { signAuthToken } from '../src/utils/jwt';

function createProtectedTestApp() {
  const app = express();
  app.use(express.json());
  app.get('/test-protected', authenticate, (req: Request, res: Response) => {
    res.status(200).json({ user: req.user });
  });
  app.use(errorHandler);
  return app;
}

describe('Feature C — JWT authenticate middleware', () => {
  const app = createProtectedTestApp();

  it('allows a valid Bearer token and attaches req.user', async () => {
    const token = signAuthToken({
      id: 'user-123',
      email: 'alice@example.com',
      role: 'USER',
    });

    const res = await request(app)
      .get('/test-protected')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toEqual({
      id: 'user-123',
      email: 'alice@example.com',
      role: 'USER',
    });
  });

  it('rejects a request with missing Authorization header with 401', async () => {
    const res = await request(app).get('/test-protected');

    expect(res.status).toBe(401);
    expect(res.body.error).toMatchObject({
      code: 'UNAUTHORIZED',
      message: expect.any(String),
    });
  });

  it('rejects a request with missing Bearer token or wrong scheme with 401', async () => {
    const basicRes = await request(app)
      .get('/test-protected')
      .set('Authorization', 'Basic dXNlcjpwYXNz');
    const emptyBearerRes = await request(app)
      .get('/test-protected')
      .set('Authorization', 'Bearer ');

    expect(basicRes.status).toBe(401);
    expect(emptyBearerRes.status).toBe(401);
  });

  it('rejects a malformed token with 401', async () => {
    const res = await request(app)
      .get('/test-protected')
      .set('Authorization', 'Bearer malformed.jwt.value');

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects an expired token with 401', async () => {
    const { jwtSecret } = getAuthConfig();
    const expiredToken = jwt.sign(
      { sub: 'user-123', email: 'alice@example.com', role: 'USER' },
      jwtSecret,
      { expiresIn: '-10s' },
    );

    const res = await request(app)
      .get('/test-protected')
      .set('Authorization', `Bearer ${expiredToken}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('rejects a token signed with an invalid signature (even with ADMIN claim) with 401', async () => {
    const forgedToken = jwt.sign(
      { sub: 'attacker', email: 'attacker@example.com', role: 'ADMIN' },
      'wrong-signing-secret',
      { expiresIn: '1h' },
    );

    const res = await request(app)
      .get('/test-protected')
      .set('Authorization', `Bearer ${forgedToken}`);

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('attaches exact authenticated user identity from verified token', async () => {
    const token = signAuthToken({
      id: 'admin-456',
      email: 'admin@example.com',
      role: 'ADMIN',
    });

    const res = await request(app)
      .get('/test-protected')
      .set('Authorization', `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body.user).toStrictEqual({
      id: 'admin-456',
      email: 'admin@example.com',
      role: 'ADMIN',
    });
  });
});
