import { Role } from '@prisma/client';
import jwt, { SignOptions } from 'jsonwebtoken';
import { getAuthConfig } from '../config/env';
import { UnauthorizedError } from '../lib/errors';

export interface AuthTokenPayload {
  id: string;
  email: string;
  role: Role;
}

export function signAuthToken(payload: AuthTokenPayload): string {
  const { jwtSecret, jwtExpiresIn } = getAuthConfig();
  const options: SignOptions = {
    expiresIn: jwtExpiresIn as SignOptions['expiresIn'],
  };

  return jwt.sign(
    {
      sub: payload.id,
      email: payload.email,
      role: payload.role,
    },
    jwtSecret,
    options,
  );
}

export function verifyAuthToken(token: string): AuthTokenPayload {
  const { jwtSecret } = getAuthConfig();

  try {
    const decoded = jwt.verify(token, jwtSecret);
    if (
      typeof decoded !== 'object' ||
      decoded === null ||
      typeof decoded.sub !== 'string' ||
      typeof decoded.email !== 'string' ||
      (decoded.role !== Role.USER && decoded.role !== Role.ADMIN)
    ) {
      throw new UnauthorizedError('Invalid authentication token');
    }

    return {
      id: decoded.sub,
      email: decoded.email,
      role: decoded.role,
    };
  } catch (err) {
    if (err instanceof UnauthorizedError) {
      throw err;
    }
    throw new UnauthorizedError('Invalid or expired authentication token');
  }
}
