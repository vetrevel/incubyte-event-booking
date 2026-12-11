import { NextFunction, Request, Response } from 'express';

export function authenticate(
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  res.status(501).json({
    error: {
      code: 'NOT_IMPLEMENTED',
      message: 'Authentication middleware not implemented',
    },
  });
}
