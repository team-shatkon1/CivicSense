import { Router } from 'express';
import {
  Assignment,
  Department,
  InfrastructureAsset,
  Issue,
  Notification,
  PreventiveTask,
  User,
  Ward,
} from '../models/index.js';
import { requireAuth, requireRole } from '../middleware/auth.js';
import { sendSuccess } from '../utils/response.js';
import { computeWardHealthScores } from '../services/prediction/predictionService.js';
import { reverseGeocode } from '../services/geospatial/geoService.js';
import { sanitizeUser } from '../utils/privacy.js';
import { NotFoundError } from '../utils/errors.js';

export const metaRouter = Router();

metaRouter.get('/wards', async (_req, res, next) => {
  try {
    const health = await computeWardHealthScores();
    const wards = await Ward.find({}).lean();
    const healthMap = new Map(health.wards.map((w) => [w.wardId, w]));
    const enriched = wards.map((w) => ({
      ...w,
      health: healthMap.get(String(w._id)) ?? null,
    }));
    sendSuccess(res, enriched, 200, { cityAverageHealth: health.cityAverage, isDemo: true });
  } catch (err) {
    next(err);
  }
});

metaRouter.get('/departments', async (_req, res, next) => {
  try {
    const depts = await Department.find({ isActive: true })
      .populate('headOfficerId', 'name')
      .lean();
    const stats = await Promise.all(
      depts.map(async (d) => {
        const [total, active, resolved, overdue, workerCount] = await Promise.all([
          Issue.countDocuments({ departmentId: d._id, status: { $ne: 'duplicate' } }),
          Issue.countDocuments({
            departmentId: d._id,
            status: { $in: ['reported', 'under_review', 'assigned', 'in_progress', 'awaiting_verification', 'reopened'] },
          }),
          Issue.countDocuments({ departmentId: d._id, status: { $in: ['resolved', 'closed'] } }),
          Issue.countDocuments({
            departmentId: d._id,
            slaBreached: true,
            status: { $in: ['reported', 'under_review', 'assigned', 'in_progress', 'awaiting_verification', 'reopened'] },
          }),
          User.countDocuments({ role: 'worker', departmentId: d._id, isActive: true }),
        ]);
        return { ...d, stats: { total, active, resolved, overdue, workerCount } };
      })
    );
    sendSuccess(res, stats);
  } catch (err) {
    next(err);
  }
});

metaRouter.get('/assets', async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.query.type) {
      filter.type = { $in: String(req.query.type).split(',') };
    }
    const assets = await InfrastructureAsset.find(filter).lean();
    sendSuccess(res, assets, 200, { simulatedRoutes: true });
  } catch (err) {
    next(err);
  }
});

metaRouter.get('/workers', requireAuth, requireRole('officer', 'admin'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = { role: 'worker', isActive: true };
    if (req.query.departmentId) filter.departmentId = req.query.departmentId;
    const workers = await User.find(filter).populate('departmentId', 'name shortName code').lean();
    const withLoad = await Promise.all(
      workers.map(async (w) => ({
        ...sanitizeUser(w as unknown as Record<string, unknown>),
        department: w.departmentId,
        activeTasks: await Issue.countDocuments({
          assignedWorkerId: w._id,
          status: { $in: ['assigned', 'in_progress', 'reopened'] },
        }),
      }))
    );
    sendSuccess(res, withLoad);
  } catch (err) {
    next(err);
  }
});

metaRouter.get('/assignments', requireAuth, requireRole('officer', 'admin', 'worker'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === 'worker') filter.workerId = req.user!._id;
    else if (req.query.workerId) filter.workerId = req.query.workerId;
    if (req.query.status) filter.status = req.query.status;

    const list = await Assignment.find(filter)
      .sort({ createdAt: -1 })
      .limit(100)
      .populate('issueId', 'complaintId title status priorityScore priorityLevel address wardName category slaDeadline')
      .populate('departmentId', 'name shortName color')
      .populate('workerId', 'name email')
      .populate('assignedBy', 'name')
      .lean();
    sendSuccess(res, list);
  } catch (err) {
    next(err);
  }
});

metaRouter.get('/notifications', requireAuth, async (req, res, next) => {
  try {
    const [items, unreadCount] = await Promise.all([
      Notification.find({ recipientId: req.user!._id }).sort({ createdAt: -1 }).limit(50).lean(),
      Notification.countDocuments({ recipientId: req.user!._id, isRead: false }),
    ]);
    sendSuccess(res, items, 200, { unreadCount });
  } catch (err) {
    next(err);
  }
});

metaRouter.patch('/notifications/read-all', requireAuth, async (req, res, next) => {
  try {
    await Notification.updateMany(
      { recipientId: req.user!._id, isRead: false },
      { $set: { isRead: true, readAt: new Date() } }
    );
    sendSuccess(res, { updated: true });
  } catch (err) {
    next(err);
  }
});

metaRouter.patch('/notifications/:id/read', requireAuth, async (req, res, next) => {
  try {
    const doc = await Notification.findOneAndUpdate(
      { _id: req.params.id, recipientId: req.user!._id },
      { $set: { isRead: true, readAt: new Date() } },
      { new: true }
    );
    if (!doc) throw new NotFoundError('Notification not found.');
    sendSuccess(res, doc);
  } catch (err) {
    next(err);
  }
});

metaRouter.get('/geocode/reverse', async (req, res, next) => {
  try {
    const lat = Number(req.query.lat ?? 18.5204);
    const lng = Number(req.query.lng ?? 73.8567);
    const result = await reverseGeocode(lng, lat);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

metaRouter.get('/global-search', requireAuth, async (req, res, next) => {
  try {
    const q = String(req.query.q ?? '').trim();
    if (q.length < 2) return sendSuccess(res, { issues: [], wards: [], departments: [] });
    const rx = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    const [issues, wards, departments, tasks] = await Promise.all([
      Issue.find({ $or: [{ complaintId: rx }, { title: rx }, { address: rx }, { wardName: rx }] })
        .select('complaintId title status priorityLevel priorityScore wardName category')
        .limit(8)
        .lean(),
      Ward.find({ $or: [{ name: rx }, { zone: rx }] }).select('name code zone').limit(5).lean(),
      Department.find({ $or: [{ name: rx }, { code: rx }] }).select('name shortName code').limit(5).lean(),
      PreventiveTask.find({ $or: [{ taskCode: rx }, { title: rx }] }).select('taskCode title status').limit(4).lean(),
    ]);
    sendSuccess(res, { issues, wards, departments, tasks });
  } catch (err) {
    next(err);
  }
});
