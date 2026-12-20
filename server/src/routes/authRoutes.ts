import { Router } from 'express';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { demoLoginSchema, loginSchema, registerSchema } from '@civicsense/shared';
import { AuditLog, User } from '../models/index.js';
import { validateBody } from '../middleware/validate.js';
import { clearAuthCookies, optionalAuth, requireAuth, setAuthCookies } from '../middleware/auth.js';
import { ConflictError, ForbiddenError, UnauthorizedError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { sanitizeUser } from '../utils/privacy.js';
import { env } from '../config/env.js';
import { DEMO_ACCOUNTS } from '../seeds/seedData.js';

export const authRouter = Router();

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 60,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: { code: 'RATE_LIMITED', message: 'Too many authentication attempts. Try again shortly.' } },
});

// Public registration creates citizen accounts ONLY (role cannot be overridden)
authRouter.post('/register', authLimiter, validateBody(registerSchema), async (req, res, next) => {
  try {
    const { name, email, password, phone, locality } = req.body;
    const existing = await User.findOne({ email: email.toLowerCase() });
    if (existing) throw new ConflictError('An account with this email already exists.');

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await User.create({
      name,
      email: email.toLowerCase(),
      passwordHash,
      role: 'citizen', // Enforced server-side
      phone,
      locality,
      isDemo: false,
      lastLoginAt: new Date(),
    });

    const csrfToken = setAuthCookies(res, user);
    await AuditLog.create({
      actorId: user._id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'USER_REGISTERED',
      resourceType: 'user',
      resourceId: String(user._id),
      ipAddress: req.ip,
    });

    sendSuccess(res, { user: sanitizeUser(user.toObject()), csrfToken }, 201);
  } catch (err) {
    next(err);
  }
});

authRouter.post('/login', authLimiter, validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email: email.toLowerCase() }).select('+passwordHash');
    if (!user || !user.isActive) throw new UnauthorizedError('Invalid email or password.');

    const match = await bcrypt.compare(password, user.passwordHash);
    if (!match) throw new UnauthorizedError('Invalid email or password.');

    user.lastLoginAt = new Date();
    await user.save();

    const csrfToken = setAuthCookies(res, user);
    sendSuccess(res, { user: sanitizeUser(user.toObject()), csrfToken });
  } catch (err) {
    next(err);
  }
});

authRouter.get('/demo-accounts', (_req, res) => {
  sendSuccess(res, {
    enabled: env.demoMode,
    accounts: env.demoMode
      ? Object.entries(DEMO_ACCOUNTS).map(([role, info]) => ({
          role,
          email: info.email,
          name: info.name,
        }))
      : [],
  });
});

// Isolated hackathon demo mode login (disabled in production unless explicitly enabled)
authRouter.post('/demo-login', authLimiter, validateBody(demoLoginSchema), async (req, res, next) => {
  try {
    if (!env.demoMode) {
      throw new ForbiddenError('Demo login is disabled in this environment.');
    }
    const { role } = req.body as { role: 'citizen' | 'officer' | 'worker' | 'admin' };
    const user = await User.findOne({ role, demoSlot: role, isDemo: true, isActive: true });
    if (!user) throw new UnauthorizedError(`Demo account for role "${role}" is not seeded.`);

    user.lastLoginAt = new Date();
    await user.save();

    const csrfToken = setAuthCookies(res, user);
    await AuditLog.create({
      actorId: user._id,
      actorEmail: user.email,
      actorRole: user.role,
      action: 'DEMO_LOGIN',
      resourceType: 'auth',
      resourceId: String(user._id),
      details: { role },
      ipAddress: req.ip,
    });

    sendSuccess(res, { user: sanitizeUser(user.toObject()), csrfToken, isDemoSession: true });
  } catch (err) {
    next(err);
  }
});

authRouter.post('/logout', (_req, res) => {
  clearAuthCookies(res);
  sendSuccess(res, { loggedOut: true });
});

// Non-erroring session probe so public pages do not trigger browser 401 console errors
authRouter.get('/session', optionalAuth, (req, res) => {
  sendSuccess(res, {
    authenticated: Boolean(req.user),
    user: req.user ? sanitizeUser(req.user.toObject()) : null,
    demoMode: env.demoMode,
  });
});

authRouter.get('/me', requireAuth, async (req, res) => {
  sendSuccess(res, {
    user: sanitizeUser(req.user!.toObject()),
    demoMode: env.demoMode,
  });
});

authRouter.patch('/profile', requireAuth, async (req, res, next) => {
  try {
    const allowed: Record<string, unknown> = {};
    if (typeof req.body.name === 'string' && req.body.name.trim().length >= 2) {
      allowed.name = req.body.name.trim().slice(0, 80);
    }
    if (typeof req.body.phone === 'string') allowed.phone = req.body.phone.trim().slice(0, 20);
    if (typeof req.body.locality === 'string') allowed.locality = req.body.locality.trim().slice(0, 100);
    if (['en', 'hi', 'mr'].includes(req.body.preferredLanguage)) {
      allowed.preferredLanguage = req.body.preferredLanguage;
    }

    const updated = await User.findByIdAndUpdate(req.user!._id, { $set: allowed }, { new: true });
    sendSuccess(res, { user: sanitizeUser(updated!.toObject()) });
  } catch (err) {
    next(err);
  }
});
