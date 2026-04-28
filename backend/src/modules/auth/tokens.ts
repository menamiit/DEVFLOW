import jwt from 'jsonwebtoken';
import { SessionTokens, User } from '../../lib/types.js';

export interface TokenPayload {
  sub: string;
  email: string;
  role: User['role'];
}

function accessSecret(): string {
  return process.env.JWT_ACCESS_SECRET ?? 'devflow-access-secret';
}

function refreshSecret(): string {
  return process.env.JWT_REFRESH_SECRET ?? 'devflow-refresh-secret';
}

export function issueTokens(user: User): SessionTokens {
  const payload: TokenPayload = {
    sub: user.id,
    email: user.email,
    role: user.role
  };

  const accessToken = jwt.sign(payload, accessSecret(), { expiresIn: '15m' });
  const refreshToken = jwt.sign(payload, refreshSecret(), { expiresIn: '30d' });

  return { accessToken, refreshToken };
}

export function verifyAccessToken(token: string): TokenPayload {
  return jwt.verify(token, accessSecret()) as TokenPayload;
}

export function verifyRefreshToken(token: string): TokenPayload {
  return jwt.verify(token, refreshSecret()) as TokenPayload;
}
