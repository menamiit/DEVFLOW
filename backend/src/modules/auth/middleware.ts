import { NextFunction, Request, Response } from 'express';
import { findUserById } from '../../lib/store.js';
import { TokenPayload, verifyAccessToken } from './tokens.js';

export interface AuthenticatedRequest extends Request {
  user?: TokenPayload;
}

export async function requireAuth(request: AuthenticatedRequest, response: Response, next: NextFunction): Promise<void> {
  const header = request.headers.authorization;
  if (!header?.startsWith('Bearer ')) {
    response.status(401).json({ error: 'Missing bearer token' });
    return;
  }

  try {
    const token = header.slice('Bearer '.length);
    const payload = verifyAccessToken(token);
    if (!(await findUserById(payload.sub))) {
      response.status(401).json({ error: 'Unknown user' });
      return;
    }

    request.user = payload;
    next();
  } catch {
    response.status(401).json({ error: 'Invalid token' });
  }
}

export function requireRole(roles: Array<TokenPayload['role']>) {
  return (request: AuthenticatedRequest, response: Response, next: NextFunction): void => {
    if (!request.user) {
      response.status(401).json({ error: 'Unauthenticated' });
      return;
    }

    if (!roles.includes(request.user.role)) {
      response.status(403).json({ error: 'Insufficient role' });
      return;
    }

    next();
  };
}
