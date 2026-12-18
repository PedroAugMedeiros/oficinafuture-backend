import { NextFunction, Request, Response, Router } from 'express';
import bcrypt from 'bcryptjs';
import { prisma } from '../lib/db';
import { requireAuth } from '../middleware/auth';
import { HttpError, handlePrismaError, isoOrNull } from '../lib/http';
import { signTokens, verifyToken } from '../lib/tokens';

const router = Router();

function publicUser(user: {
  id: string;
  username: string;
  createdAt?: Date;
  updatedAt?: Date;
}): Record<string, unknown> {
  return {
    id: user.id,
    username: user.username,
    created_at: isoOrNull(user.createdAt),
    updated_at: isoOrNull(user.updatedAt),
  };
}

function readCredentials(req: Request): { username: string; password: string } {
  const body = (req.body ?? {}) as Record<string, unknown>;
  const username = typeof body.username === 'string' ? body.username.trim() : '';
  const password = typeof body.password === 'string' ? body.password : '';
  if (!username || !password) {
    throw new HttpError(400, 'Informe "username" e "password".');
  }
  return { username, password };
}

type Handler = (req: Request, res: Response, next: NextFunction) => Promise<void>;
function wrap(handler: Handler): Handler {
  return async (req, res, next) => {
    try {
      await handler(req, res, next);
    } catch (err) {
      next(err);
    }
  };
}

// POST /api/auth/register {username,password} -> 201 {access,refresh,user}
router.post(
  '/register',
  wrap(async (req, res) => {
    const { username, password } = readCredentials(req);
    if (username.length < 3) {
      throw new HttpError(400, '"username" deve ter ao menos 3 caracteres.');
    }
    if (password.length < 4) {
      throw new HttpError(400, '"password" deve ter ao menos 4 caracteres.');
    }
    try {
      const passwordHash = await bcrypt.hash(password, 10);
      const user = await prisma.user.create({ data: { username, passwordHash } });
      res.status(201).json({ ...signTokens(user), user: publicUser(user) });
    } catch (err) {
      if (err instanceof HttpError) throw err;
      handlePrismaError(err); // username duplicado -> 409
    }
  }),
);

// POST /api/auth/token/ {username,password} -> {access,refresh}
router.post(
  '/token',
  wrap(async (req, res) => {
    const { username, password } = readCredentials(req);
    const user = await prisma.user.findUnique({ where: { username } });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new HttpError(401, 'Credenciais inválidas.');
    }
    res.json(signTokens(user));
  }),
);

// POST /api/auth/token/refresh/ {refresh} -> {access,refresh}
router.post(
  '/token/refresh',
  wrap(async (req, res) => {
    const refresh = (req.body as Record<string, unknown> | undefined)?.refresh;
    if (typeof refresh !== 'string' || !refresh) {
      throw new HttpError(400, 'Informe "refresh".');
    }
    let payload;
    try {
      payload = verifyToken(refresh, 'refresh');
    } catch {
      throw new HttpError(401, 'Refresh token inválido ou expirado.');
    }
    const user = await prisma.user.findUnique({ where: { id: payload.sub } });
    if (!user) throw new HttpError(401, 'Usuário do token não existe mais.');
    res.json(signTokens(user));
  }),
);

// GET /api/auth/me (Bearer) -> user sem hash
router.get(
  '/me',
  requireAuth,
  wrap(async (req, res) => {
    const user = await prisma.user.findUnique({ where: { id: req.user!.id } });
    if (!user) throw new HttpError(404, 'Usuário não encontrado.');
    res.json(publicUser(user));
  }),
);

export default router;
