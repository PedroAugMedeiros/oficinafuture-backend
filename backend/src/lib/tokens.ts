import jwt, { SignOptions } from 'jsonwebtoken';

export interface TokenPayload {
  sub: string;
  username: string;
  type: 'access' | 'refresh';
}

function secret(kind: 'access' | 'refresh'): string {
  const value =
    kind === 'refresh'
      ? process.env.JWT_REFRESH_SECRET || process.env.JWT_SECRET
      : process.env.JWT_SECRET;
  if (value) return value;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET não configurado.');
  }
  return 'dev-only-secret-change-me';
}

export function signTokens(user: { id: string; username: string }): {
  access: string;
  refresh: string;
} {
  const accessOpts: SignOptions = {
    expiresIn: (process.env.JWT_ACCESS_EXPIRES_IN || '1h') as SignOptions['expiresIn'],
  };
  const refreshOpts: SignOptions = {
    expiresIn: (process.env.JWT_REFRESH_EXPIRES_IN || '7d') as SignOptions['expiresIn'],
  };
  const access = jwt.sign(
    { sub: user.id, username: user.username, type: 'access' } satisfies TokenPayload,
    secret('access'),
    accessOpts,
  );
  const refresh = jwt.sign(
    { sub: user.id, username: user.username, type: 'refresh' } satisfies TokenPayload,
    secret('refresh'),
    refreshOpts,
  );
  return { access, refresh };
}

export function verifyToken(token: string, kind: 'access' | 'refresh'): TokenPayload {
  const payload = jwt.verify(token, secret(kind)) as TokenPayload;
  if (payload.type !== kind || !payload.sub) {
    throw new Error('Tipo de token inválido.');
  }
  return payload;
}
