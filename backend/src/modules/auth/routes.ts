import { Router } from 'express';
import { z } from 'zod';
import {
  consumeRefreshToken,
  createSessionTokens,
  createUser,
  findUserByEmail,
  findUserById,
  verifyUserPassword
} from '../../lib/store.js';
import { AuthenticatedRequest, requireAuth } from './middleware.js';
import { issueTokens, verifyRefreshToken } from './tokens.js';
import { User } from '../../lib/types.js';

const registerSchema = z.object({
  email: z.string().email(),
  name: z.string().min(2),
  password: z.string().min(8),
  role: z.enum(['admin', 'manager', 'developer']).optional(),
  githubLogin: z.string().min(2).optional().nullable()
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1)
});

const refreshSchema = z.object({
  refreshToken: z.string().min(1)
});

export function createAuthRouter(): Router {
  const router = Router();

  router.post('/register', async (request, response) => {
    const parsed = registerSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid registration payload', issues: parsed.error.flatten() });
      return;
    }

    if (await findUserByEmail(parsed.data.email)) {
      response.status(409).json({ error: 'Email already in use' });
      return;
    }

    const user = await createUser(parsed.data);
    const tokens = issueTokens(user);
    await createSessionTokens({ ...tokens, userId: user.id });

    response.status(201).json({
      user: serializeUser(user),
      tokens
    });
  });

  router.post('/login', async (request, response) => {
    const parsed = loginSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid login payload', issues: parsed.error.flatten() });
      return;
    }

    const user = await findUserByEmail(parsed.data.email);
    if (!user || !verifyUserPassword(user, parsed.data.password)) {
      response.status(401).json({ error: 'Invalid email or password' });
      return;
    }

    const tokens = issueTokens(user);
    await createSessionTokens({ ...tokens, userId: user.id });

    response.json({
      user: serializeUser(user),
      tokens
    });
  });

  router.post('/refresh', async (request, response) => {
    const parsed = refreshSchema.safeParse(request.body);
    if (!parsed.success) {
      response.status(400).json({ error: 'Invalid refresh payload', issues: parsed.error.flatten() });
      return;
    }

    const payload = verifyRefreshToken(parsed.data.refreshToken);
    const userId = await consumeRefreshToken(parsed.data.refreshToken);
    if (!userId) {
      response.status(401).json({ error: 'Refresh token expired or revoked' });
      return;
    }

    const user = await findUserById(userId);
    if (!user || user.id !== payload.sub) {
      response.status(401).json({ error: 'Refresh token no longer valid' });
      return;
    }

    const tokens = issueTokens(user);
    await createSessionTokens({ ...tokens, userId: user.id });

    response.json({
      user: serializeUser(user),
      tokens
    });
  });

  router.get('/me', requireAuth, async (request: AuthenticatedRequest, response) => {
    const user = request.user ? await findUserById(request.user.sub) : undefined;
    if (!user) {
      response.status(404).json({ error: 'User not found' });
      return;
    }

    response.json({ user: serializeUser(user) });
  });

  return router;
}

function serializeUser(user: User) {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    role: user.role,
    githubLogin: user.githubLogin,
    createdAt: user.createdAt
  };
}
