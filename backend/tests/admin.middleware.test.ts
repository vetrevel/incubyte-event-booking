import express, { Request, Response } from 'express';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { authenticate } from '../src/middleware/auth.middleware';
import { errorHandler } from '../src/middleware/error.middleware';
import { requireAdmin } from '../src/middleware/role.middleware';
import { signAuthToken } from '../src/utils/jwt';

function createAdminTestApp() {
  const app = express();
  app.use(express.json());
  app.post(
    '/test-admin-only',
    authenticate,
    requireAdmin,
    (req: Request, res: Response) => {
      res.status(200).json({ ok: true, user: req.user });
    },
  );
  app.use(errorHandler);
  return app;
}

describe('Feature D — requireAdmin middleware', () => {
  const app = createAdminTestApp();

  it('returns 403 when an authenticated USER accesses an admin-only route (ignoring client role)', async () => {
    const userToken = signAuthToken({
      id: 'user-1',
      email: 'user@example.com',
      role: 'USER',
    });

    const res = await request(app)
      .post('/test-admin-only')
      .set('Authorization', `Bearer ${userToken}`)
      .send({ role: 'ADMIN' });

    expect(res.status).toBe(403);
    expect(res.body.error).toMatchObject({
      code: 'FORBIDDEN',
      message: expect.any(String),
    });
  });

  it('allows an authenticated ADMIN to access an admin-only route', async () => {
    const adminToken = signAuthToken({
      id: 'admin-1',
      email: 'admin@example.com',
      role: 'ADMIN',
    });

    const res = await request(app)
      .post('/test-admin-only')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({});

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      ok: true,
      user: {
        id: 'admin-1',
        email: 'admin@example.com',
        role: 'ADMIN',
      },
    });
  });

  it('returns 401 when token is missing', async () => {
    const res = await request(app).post('/test-admin-only').send({});

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 when token is invalid', async () => {
    const res = await request(app)
      .post('/test-admin-only')
      .set('Authorization', 'Bearer invalid.token.here')
      .send({});

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });
});
