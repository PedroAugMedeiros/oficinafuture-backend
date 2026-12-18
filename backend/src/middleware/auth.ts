import { NextFunction, Request, Response } from 'express';
import { verifyToken } from '../lib/tokens';
import { sendError } from '../lib/http';

export interface AuthUser {
  id: string;
  username: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}

export function requireAuth(req: Request, res: Response, next: NextFunction): void {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    sendError(res, 401, 'Token de acesso ausente.');
    return;
  }
  try {
    const payload = verifyToken(header.slice('Bearer '.length).trim(), 'access');
    req.user = { id: payload.sub, username: payload.username };
    next();
  } catch {
    sendError(res, 401, 'Token de acesso inválido ou expirado.');
  }
}

export default requireAuth;
