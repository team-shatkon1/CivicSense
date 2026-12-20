import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import type { UserRole } from '@civicsense/shared';
import { env } from '../config/env.js';
import { User, type IUser } from '../models/User.js';
import { ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { createCsrfToken, safeCompare } from '../utils/crypto.js';

export const AUTH_COOKIE_NAME = 'civicsense_session';
export const CSRF_COOKIE_NAME = 'civicsense_csrf';

export interface AuthJwtPayload {
  sub: string;
  role: UserRole;
  sid: string;
}

declare global {
  namespace Express {
    interface Request {
      user?: IUser;
      authPayload?: AuthJwtPayload;
    }
  }
}

export function setAuthCookies(res: Response, user: IUser): string {
  const sid = `${user._id.toString()}.${Date.now()}`;
  const token = jwt.sign(
    { sub: user._id.toString(), role: user.role, sid } satisfies AuthJwtPayload,
    env.jwtSecret,
    { expiresIn: '7d' }
  );
  const csrf = createCsrfToken(sid);

  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });

  // Readable by frontend to echo back in X-CSRF-Token header
  res.cookie(CSRF_COOKIE_NAME, csrf, {
    httpOnly: false,
    secure: env.cookieSecure,
    sameSite: env.cookieSameSite,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });

  return csrf;
}

export function clearAuthCookies(res: Response): void {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  res.clearCookie(CSRF_COOKIE_NAME, { path: '/' });
}

export async function optionalAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) return next();
    const payload = jwt.verify(token, env.jwtSecret) as AuthJwtPayload;
    const user = await User.findById(payload.sub);
    if (user && user.isActive) {
      req.user = user;
      req.authPayload = payload;
    }
  } catch {
    // Ignore invalid optional tokens
  }
  next();
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.[AUTH_COOKIE_NAME];
    if (!token) throw new UnauthorizedError('Please sign in to continue.');
    const payload = jwt.verify(token, env.jwtSecret) as AuthJwtPayload;
    const user = await User.findById(payload.sub);
    if (!user || !user.isActive) {
      throw new UnauthorizedError('Your session is no longer valid.');
    }
    req.user = user;
    req.authPayload = payload;
    next();
  } catch (err) {
    if (err instanceof UnauthorizedError) return next(err);
    next(new UnauthorizedError('Invalid or expired session.'));
  }
}

export function requireRole(...roles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) return next(new UnauthorizedError());
    if (!roles.includes(req.user.role)) {
      return next(new ForbiddenError(`This action requires role: ${roles.join(' or ')}.`));
    }
    next();
  };
}

/**
 * Lightweight CSRF protection for cookie-authenticated state-changing requests:
 * Checks Origin/Referer allowlist when present, and validates double-submit token
 * when the header is provided (browser client always sends X-CSRF-Token).
 */
export function csrfGuard(req: Request, _res: Response, next: NextFunction): void {
  const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS']);
  if (safeMethods.has(req.method)) return next();

  const origin = req.headers.origin;
  if (origin && !env.corsOrigins.includes(origin) && env.isProd) {
    return next(new ForbiddenError('Untrusted request origin.'));
  }

  const headerToken = req.headers['x-csrf-token'];
  const cookieToken = req.cookies?.[CSRF_COOKIE_NAME];
  if (cookieToken && typeof headerToken === 'string' && !safeCompare(cookieToken, headerToken)) {
    return next(new ForbiddenError('CSRF verification failed.'));
  }

  next();
}
