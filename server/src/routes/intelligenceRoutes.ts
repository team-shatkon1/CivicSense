import { Router } from 'express';
import {
  ACTIVE_ISSUE_STATUSES,
  CATEGORY_LABELS,
  copilotQuerySchema,
  createPreventiveTaskSchema,
  monsoonSimulateSchema,
  type IssueCategory,
  type WeatherScenario,
} from '@civicsense/shared';
import {
  Department,
  Issue,
  PreventiveTask,
  RepairEvidence,
  SystemSettings,
  User,
} from '../models/index.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { sendSuccess } from '../utils/response.js';
import { generateTaskCode } from '../utils/crypto.js';
import { sanitizeIssueForPublic } from '../utils/privacy.js';
import { getCurrentWeather, simulateMonsoonScenario } from '../services/weather/weatherService.js';
import {
  analyzeRootCauseChains,
  computeWardHealthScores,
  getRiskAssessments,
} from '../services/prediction/predictionService.js';
import { answerCopilotQuestion } from '../services/copilot/copilotService.js';
import { notifyUser } from '../services/notifications/notificationService.js';
import { emitToStaff } from '../sockets/index.js';

export const intelligenceRouter = Router();

// Public & staff analytics summary (all live MongoDB aggregations!)
intelligenceRouter.get('/analytics/overview', optionalAuth, async (req, res, next) => {
  try {
    const wardId = req.query.wardId && req.query.wardId !== 'all' ? String(req.query.wardId) : undefined;
    const category = req.query.category && req.query.category !== 'all' ? String(req.query.category) : undefined;
    const days = req.query.days ? Math.min(365, Math.max(7, Number(req.query.days))) : 90;
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    const baseFilter: Record<string, unknown> = {
      status: { $ne: 'duplicate' },
      createdAt: { $gte: since },
    };
    if (wardId) baseFilter.wardId = wardId;
    if (category) baseFilter.category = category;

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);

    const [
      totalIssues,
      activeIssues,
      criticalIssues,
      overdueIssues,
      resolvedIssues,
      resolvedToday,
      awaitingVerification,
      byCategoryAgg,
      byStatusAgg,
      trendAgg,
      resolvedDocs,
      wardHealth,
      departments,
      recentResolvedEvidence,
    ] = await Promise.all([
      Issue.countDocuments(baseFilter),
      Issue.countDocuments({ ...baseFilter, status: { $in: ACTIVE_ISSUE_STATUSES } }),
      Issue.countDocuments({ ...baseFilter, status: { $in: ACTIVE_ISSUE_STATUSES }, priorityLevel: 'critical' }),
      Issue.countDocuments({ ...baseFilter, status: { $in: ACTIVE_ISSUE_STATUSES }, slaBreached: true }),
      Issue.countDocuments({ ...baseFilter, status: { $in: ['resolved', 'closed'] } }),
      Issue.countDocuments({ status: { $in: ['resolved', 'closed'] }, resolvedAt: { $gte: todayStart } }),
      Issue.countDocuments({ ...baseFilter, status: 'awaiting_verification' }),
      Issue.aggregate([
        { $match: baseFilter },
        { $group: { _id: '$category', count: { $sum: 1 }, active: { $sum: { $cond: [{ $in: ['$status', ACTIVE_ISSUE_STATUSES] }, 1, 0] } } } },
        { $sort: { count: -1 } },
      ]),
      Issue.aggregate([
        { $match: baseFilter },
        { $group: { _id: '$status', count: { $sum: 1 } } },
      ]),
      Issue.aggregate([
        { $match: baseFilter },
        {
          $group: {
            _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt' } },
            reported: { $sum: 1 },
            resolved: { $sum: { $cond: [{ $in: ['$status', ['resolved', 'closed']] }, 1, 0] } },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      Issue.find({ ...baseFilter, resolvedAt: { $exists: true } })
        .select('createdAt resolvedAt')
        .lean(),
      computeWardHealthScores(),
      Department.find({ isActive: true }).lean(),
      RepairEvidence.find({ status: 'approved' })
        .sort({ createdAt: -1 })
        .limit(4)
        .populate('issueId', 'complaintId title category wardName address resolvedAt status priorityScore')
        .lean(),
    ]);

    // Median resolution time (hours)
    const durations = resolvedDocs
      .map((d) => (new Date(d.resolvedAt!).getTime() - new Date(d.createdAt).getTime()) / (1000 * 3600))
      .filter((h) => h >= 0)
      .sort((a, b) => a - b);
    const medianResolutionHours =
      durations.length > 0
        ? Math.round(
            (durations.length % 2 === 1
              ? durations[Math.floor(durations.length / 2)]
              : (durations[durations.length / 2 - 1] + durations[durations.length / 2]) / 2) * 10
          ) / 10
        : null;

    const deptPerformance = await Promise.all(
      departments.map(async (d) => {
        const df = { ...baseFilter, departmentId: d._id };
        const [dTotal, dResolved, dOverdue] = await Promise.all([
          Issue.countDocuments(df),
          Issue.countDocuments({ ...df, status: { $in: ['resolved', 'closed'] } }),
          Issue.countDocuments({ ...df, status: { $in: ACTIVE_ISSUE_STATUSES }, slaBreached: true }),
        ]);
        return {
          departmentId: String(d._id),
          code: d.code,
          name: d.name,
          shortName: d.shortName,
          color: d.color,
          total: dTotal,
          resolved: dResolved,
          overdue: dOverdue,
          resolutionRate: dTotal > 0 ? Math.round((dResolved / dTotal) * 100) : 0,
        };
      })
    );

    // Group daily trend into cleaner ~12-point timeline if > 20 days
    const trendPoints: Array<{ date: string; reported: number; resolved: number }> = [];
    if (trendAgg.length > 24) {
      const bucketSize = Math.ceil(trendAgg.length / 12);
      for (let i = 0; i < trendAgg.length; i += bucketSize) {
        const slice = trendAgg.slice(i, i + bucketSize);
        trendPoints.push({
          date: slice[0]._id.slice(5),
          reported: slice.reduce((a, b) => a + b.reported, 0),
          resolved: slice.reduce((a, b) => a + b.resolved, 0),
        });
      }
    } else {
      for (const t of trendAgg) {
        trendPoints.push({ date: t._id.slice(5), reported: t.reported, resolved: t.resolved });
      }
    }

    const recentResolved = await Issue.find({ ...baseFilter, status: { $in: ['resolved', 'closed'] } })
      .sort({ resolvedAt: -1 })
      .limit(6)
      .lean();

    sendSuccess(res, {
      summary: {
        totalIssues,
        activeIssues,
        criticalIssues,
        overdueIssues,
        resolvedIssues,
        resolvedToday,
        awaitingVerification,
        resolutionRate: totalIssues > 0 ? Math.round((resolvedIssues / totalIssues) * 100) : 0,
        medianResolutionHours,
        cityWardHealthAverage: wardHealth.cityAverage,
      },
      byCategory: byCategoryAgg.map((c) => ({
        category: c._id,
        label: CATEGORY_LABELS[c._id as IssueCategory] ?? c._id,
        count: c.count,
        active: c.active,
      })),
      byStatus: byStatusAgg.map((s) => ({ status: s._id, count: s.count })),
      trends: trendPoints,
      departmentPerformance: deptPerformance,
      wardHealth,
      recentResolved: recentResolved.map((i) => sanitizeIssueForPublic(i as unknown as Record<string, unknown>)),
      beforeAfterShowcases: recentResolvedEvidence
        .filter((e) => e.beforeImageUrl && e.afterImages?.[0]?.url && e.issueId)
        .map((e) => ({
          evidenceId: String(e._id),
          issue: e.issueId,
          beforeImageUrl: e.beforeImageUrl,
          afterImageUrl: e.afterImages[0].url,
          workNotes: e.workNotes,
        })),
      metaNote: 'Demonstration dataset — prototype SLA targets (Critical 6h, High 24h, Medium 72h, Low 7d).',
    });
  } catch (err) {
    next(err);
  }
});

// Hotspots & Root-Cause intelligence
intelligenceRouter.get('/hotspots', optionalAuth, async (_req, res, next) => {
  try {
    const [recurring, rootCauses, corridorIssues] = await Promise.all([
      Issue.find({ 'recurrenceInformation.isRecurring': true, status: { $ne: 'duplicate' } })
        .sort({ 'recurrenceInformation.nearbyCount90d': -1, priorityScore: -1 })
        .limit(24)
        .lean(),
      analyzeRootCauseChains(),
      Issue.find({
        status: { $in: ACTIVE_ISSUE_STATUSES },
        'emergencyCorridorImpact.isAffected': true,
      })
        .sort({ priorityScore: -1 })
        .limit(20)
        .lean(),
    ]);

    sendSuccess(res, {
      recurringHotspots: recurring.map((i) => sanitizeIssueForPublic(i as unknown as Record<string, unknown>)),
      rootCauseChains: rootCauses,
      emergencyCorridorRisks: corridorIssues.map((i) => sanitizeIssueForPublic(i as unknown as Record<string, unknown>)),
    });
  } catch (err) {
    next(err);
  }
});

// Predictive Infrastructure Failure Risk Engine
intelligenceRouter.get('/predictions', requireAuth, requireRole('officer', 'admin'), async (req, res, next) => {
  try {
    const scenario = req.query.scenario as WeatherScenario | undefined;
    const validScenario =
      scenario && ['normal', 'light', 'heavy', 'extreme'].includes(scenario) ? scenario : undefined;
    const result = await getRiskAssessments(validScenario);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

// Preventive Tasks CRUD
intelligenceRouter.get('/preventive-tasks', requireAuth, requireRole('officer', 'admin', 'worker'), async (req, res, next) => {
  try {
    const filter: Record<string, unknown> = {};
    if (req.user!.role === 'worker') filter.assignedWorkerId = req.user!._id;
    const tasks = await PreventiveTask.find(filter)
      .sort({ createdAt: -1 })
      .populate('wardId', 'name zone')
      .populate('departmentId', 'name shortName color')
      .populate('assignedWorkerId', 'name')
      .populate('createdBy', 'name')
      .lean();
    sendSuccess(res, tasks);
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.post('/preventive-tasks', requireAuth, requireRole('officer', 'admin'), validateBody(createPreventiveTaskSchema), async (req, res, next) => {
  try {
    const body = req.body;
    const task = await PreventiveTask.create({
      taskCode: generateTaskCode(),
      title: body.title,
      description: body.description,
      category: body.category,
      wardId: body.wardId,
      departmentId: body.departmentId,
      assignedWorkerId: body.assignedWorkerId,
      createdBy: req.user!._id,
      location:
        typeof body.lng === 'number' && typeof body.lat === 'number'
          ? { type: 'Point', coordinates: [body.lng, body.lat] }
          : undefined,
      address: body.address,
      riskScore: body.riskScore,
      relatedIssueIds: body.relatedIssueIds ?? [],
      sourceType: body.sourceType,
      status: body.assignedWorkerId ? 'assigned' : 'scheduled',
      dueAt: body.dueAt ? new Date(body.dueAt) : new Date(Date.now() + 48 * 3600 * 1000),
      isDemo: false,
    });

    if (body.assignedWorkerId) {
      await notifyUser({
        recipientId: body.assignedWorkerId,
        type: 'preventive_task',
        title: `Preventive task: ${task.taskCode}`,
        message: task.title,
        link: '/worker/tasks',
        severity: 'warning',
      });
    }

    emitToStaff('preventive_task:created', { taskCode: task.taskCode, title: task.title });
    sendSuccess(res, task, 201);
  } catch (err) {
    next(err);
  }
});

// Weather & Isolated Monsoon Simulation
intelligenceRouter.get('/weather', optionalAuth, async (req, res, next) => {
  try {
    const sc = req.query.scenario as WeatherScenario | undefined;
    const valid = sc && ['normal', 'light', 'heavy', 'extreme'].includes(sc) ? sc : undefined;
    const weather = await getCurrentWeather(valid);
    sendSuccess(res, weather);
  } catch (err) {
    next(err);
  }
});

intelligenceRouter.post('/monsoon/simulate', requireAuth, requireRole('officer', 'admin'), validateBody(monsoonSimulateSchema), async (req, res, next) => {
  try {
    const { scenario, wardId } = req.body;
    const result = await simulateMonsoonScenario(scenario, wardId);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

// Verification Queue
intelligenceRouter.get('/verification/queue', requireAuth, requireRole('officer', 'admin'), async (req, res, next) => {
  try {
    const status = req.query.status ? String(req.query.status) : 'submitted';
    const queue = await RepairEvidence.find(status === 'all' ? {} : { status })
      .sort({ createdAt: -1 })
      .populate({
        path: 'issueId',
        populate: [
          { path: 'departmentId', select: 'name shortName color' },
          { path: 'wardId', select: 'name zone' },
        ],
      })
      .populate('workerId', 'name email phone')
      .lean();
    sendSuccess(res, queue);
  } catch (err) {
    next(err);
  }
});

// CivicSense AI Copilot
intelligenceRouter.post('/copilot', requireAuth, requireRole('officer', 'admin'), validateBody(copilotQuerySchema), async (req, res, next) => {
  try {
    const result = await answerCopilotQuestion(req.body.question, {
      contextIssueId: req.body.contextIssueId,
      scenario: req.body.scenario,
    });
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

// Executive Printable Report payload
intelligenceRouter.get('/reports/summary', requireAuth, requireRole('officer', 'admin'), async (_req, res, next) => {
  try {
    const [health, risks, simHeavy, settings, workerCount, activeIssues, criticalIssues] = await Promise.all([
      computeWardHealthScores(),
      getRiskAssessments('normal'),
      simulateMonsoonScenario('heavy'),
      SystemSettings.findOne({ key: 'global' }).lean(),
      User.countDocuments({ role: 'worker', isActive: true }),
      Issue.countDocuments({ status: { $in: ACTIVE_ISSUE_STATUSES } }),
      Issue.countDocuments({ status: { $in: ACTIVE_ISSUE_STATUSES }, priorityLevel: 'critical' }),
    ]);

    sendSuccess(res, {
      generatedAt: new Date().toISOString(),
      city: settings?.cityConfig?.cityName ?? 'Pune',
      activeIssues,
      criticalIssues,
      activeFieldWorkers: workerCount,
      cityAverageHealth: health.cityAverage,
      wards: health.wards,
      topRisks: (risks.items as Array<unknown>).slice(0, 8),
      monsoonSummary: {
        scenario: 'heavy',
        newCriticalCount: simHeavy.comparison.newCriticalCount,
        affectedCorridors: simHeavy.affectedCorridors,
      },
      disclaimer: 'Demonstration dataset and prototype SLA targets — generated by CivicSense.',
    });
  } catch (err) {
    next(err);
  }
});
