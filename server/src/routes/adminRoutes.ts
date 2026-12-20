import { Router } from 'express';
import {
  AuditLog,
  Department,
  SystemSettings,
  User,
  Ward,
} from '../models/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { ForbiddenError, NotFoundError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { sanitizeUser } from '../utils/privacy.js';
import { env } from '../config/env.js';
import { seedDatabase } from '../seeds/seedData.js';

export const adminRouter = Router();

adminRouter.use(requireAuth, requireRole('admin'));

adminRouter.get('/settings', async (_req, res, next) => {
  try {
    const settings = await SystemSettings.findOne({ key: 'global' }).lean();
    sendSuccess(res, { settings, demoMode: env.demoMode });
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/settings', async (req, res, next) => {
  try {
    const allowedKeys = [
      'cityConfig',
      'priorityWeights',
      'slaTargetsHours',
      'healthScoreWeights',
      'duplicateRadiusMeters',
      'safetyOverrideEnabled',
      'safetyOverrideFloor',
      'activeWeatherScenario',
      'weatherMode',
      'demoBannerEnabled',
    ];
    const patch: Record<string, unknown> = {};
    for (const k of allowedKeys) {
      if (req.body[k] !== undefined) patch[k] = req.body[k];
    }

    const updated = await SystemSettings.findOneAndUpdate(
      { key: 'global' },
      { $set: patch },
      { new: true, upsert: true }
    );

    await AuditLog.create({
      actorId: req.user!._id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'SYSTEM_SETTINGS_UPDATED',
      resourceType: 'settings',
      details: { updatedKeys: Object.keys(patch) },
    });

    sendSuccess(res, updated);
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/users', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.role && req.query.role !== 'all') filter.role = req.query.role;
    if (req.query.search) {
      const rx = new RegExp(String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
      filter.$or = [{ name: rx }, { email: rx }];
    }
    const users = await User.find(filter)
      .sort({ role: 1, createdAt: -1 })
      .limit(120)
      .populate('departmentId', 'name shortName code')
      .populate('wardId', 'name code')
      .lean();

    sendSuccess(res, users.map((u) => sanitizeUser(u as unknown as Record<string, unknown>)));
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/users/:id', async (req, res, next) => {
  try {
    const patch: Record<string, unknown> = {};
    if (['citizen', 'officer', 'worker', 'admin'].includes(req.body.role)) {
      patch.role = req.body.role;
    }
    if (typeof req.body.isActive === 'boolean') patch.isActive = req.body.isActive;
    if (req.body.departmentId) patch.departmentId = req.body.departmentId;
    if (req.body.wardId) patch.wardId = req.body.wardId;

    const user = await User.findByIdAndUpdate(req.params.id, { $set: patch }, { new: true });
    if (!user) throw new NotFoundError('User not found.');

    await AuditLog.create({
      actorId: req.user!._id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: 'USER_UPDATED',
      resourceType: 'user',
      resourceId: String(user._id),
      details: patch,
    });

    sendSuccess(res, sanitizeUser(user.toObject()));
  } catch (err) {
    next(err);
  }
});

adminRouter.get('/audit-logs', async (req, res, next) => {
  try {
    const limit = Math.min(200, Math.max(10, Number(req.query.limit ?? 80)));
    const logs = await AuditLog.find({}).sort({ createdAt: -1 }).limit(limit).lean();
    sendSuccess(res, logs);
  } catch (err) {
    next(err);
  }
});

adminRouter.post('/departments', async (req, res, next) => {
  try {
    const dept = await Department.create({
      code: String(req.body.code).toUpperCase().trim(),
      name: String(req.body.name).trim(),
      shortName: String(req.body.shortName ?? req.body.name).trim(),
      description: String(req.body.description ?? ''),
      contactEmail: String(req.body.contactEmail ?? ''),
      color: String(req.body.color ?? '#0F766E'),
      isActive: true,
    });
    sendSuccess(res, dept, 201);
  } catch (err) {
    next(err);
  }
});

adminRouter.patch('/wards/:id', async (req, res, next) => {
  try {
    const patch: Record<string, unknown> = {};
    if (typeof req.body.drainageVulnerability === 'number') patch.drainageVulnerability = req.body.drainageVulnerability;
    if (['low', 'moderate', 'high', 'severe'].includes(req.body.monsoonRiskLevel)) {
      patch.monsoonRiskLevel = req.body.monsoonRiskLevel;
    }
    if (typeof req.body.populationEstimate === 'number') patch.populationEstimate = req.body.populationEstimate;
    const ward = await Ward.findByIdAndUpdate(req.params.id, { $set: patch }, { new: true });
    if (!ward) throw new NotFoundError('Ward not found.');
    sendSuccess(res, ward);
  } catch (err) {
    next(err);
  }
});

// Reset demo environment (strictly restricted to demoMode!)
adminRouter.post('/demo/reset', async (_req, res, next) => {
  try {
    if (!env.demoMode) {
      throw new ForbiddenError('Demo reset is strictly disabled outside demo mode.');
    }
    const counts = await seedDatabase({ reset: true });
    sendSuccess(res, { reset: true, counts });
  } catch (err) {
    next(err);
  }
});
