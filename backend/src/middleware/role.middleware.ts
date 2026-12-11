import { NextFunction, Request, Response } from 'express';

export function requireAdmin(
  _req: Request,
  res: Response,
  _next: NextFunction,
): void {
  res.status(501).json({
    error: {
      code: 'NOT_IMPLEMENTED',
      message: 'Admin authorization middleware not implemented',
    },
  });
}
