import { Router } from 'express';
import {
  ACTIVE_ISSUE_STATUSES,
  ALLOWED_STATUS_TRANSITIONS,
  CATEGORY_TO_DEPARTMENT_CODE,
  assignIssueSchema,
  createIssueSchema,
  duplicateCheckSchema,
  feedbackSchema,
  overridePrioritySchema,
  reopenIssueSchema,
  updateIssueStatusSchema,
  verifyRepairSchema,
  type IssueCategory,
  type IssueStatus,
} from '@civicsense/shared';
import {
  Assignment,
  AuditLog,
  CitizenReport,
  ComplaintActivity,
  Department,
  Feedback,
  Issue,
  PriorityHistory,
  RepairEvidence,
  Support,
  User,
  Verification,
  Ward,
} from '../models/index.js';
import { optionalAuth, requireAuth, requireRole } from '../middleware/auth.js';
import { validateBody } from '../middleware/validate.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';
import { escapeCsvCell, generateComplaintId, generateTrackingToken } from '../utils/crypto.js';
import { generalizeCoords, sanitizeIssueForPublic } from '../utils/privacy.js';
import { loadImageBytesForAi } from '../utils/storage.js';
import { detectPotentialDuplicates, findWardForLocation } from '../services/geospatial/geoService.js';
import { computePriorityForLocation, recalculateAndSaveIssuePriority } from '../services/priority/priorityService.js';
import { analyzeRepairComparison } from '../services/ai/aiService.js';
import { notifyOfficersAndAdmins, notifyUser } from '../services/notifications/notificationService.js';
import { emitToPublic, emitToStaff } from '../sockets/index.js';

export const issueRouter = Router();

function buildFilterQuery(query: Record<string, unknown>, isStaff: boolean) {
  const filter: Record<string, unknown> = {};

  if (query.wardId && query.wardId !== 'all') filter.wardId = query.wardId;
  if (query.category && query.category !== 'all') {
    const cats = String(query.category).split(',').filter(Boolean);
    filter.category = cats.length > 1 ? { $in: cats } : cats[0];
  }
  if (query.priorityLevel && query.priorityLevel !== 'all') {
    const levels = String(query.priorityLevel).split(',').filter(Boolean);
    filter.priorityLevel = levels.length > 1 ? { $in: levels } : levels[0];
  }
  if (query.status && query.status !== 'all') {
    const statuses = String(query.status).split(',').filter(Boolean);
    filter.status = statuses.length > 1 ? { $in: statuses } : statuses[0];
  }
  if (query.departmentId && query.departmentId !== 'all') filter.departmentId = query.departmentId;
  if (query.assignedWorkerId && query.assignedWorkerId !== 'all') {
    filter.assignedWorkerId = query.assignedWorkerId;
  }
  if (query.overdue === 'true') {
    filter.slaBreached = true;
    filter.status = { $in: ACTIVE_ISSUE_STATUSES };
  }
  if (query.recurring === 'true') {
    filter['recurrenceInformation.isRecurring'] = true;
  }
  if (query.corridorOnly === 'true') {
    filter['emergencyCorridorImpact.isAffected'] = true;
  }
  if (query.from || query.to) {
    const range: Record<string, Date> = {};
    if (query.from) range.$gte = new Date(String(query.from));
    if (query.to) range.$lte = new Date(String(query.to));
    filter.createdAt = range;
  }
  if (query.search && String(query.search).trim()) {
    const rx = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ complaintId: rx }, { title: rx }, { address: rx }, { wardName: rx }];
  }
  if (!isStaff && query.includeDuplicates !== 'true') {
    filter.status = filter.status ?? { $ne: 'duplicate' };
  }

  return filter;
}

// Public complaint tracking by complaintId or trackingToken (privacy-sanitized)
issueRouter.get('/track/:identifier', async (req, res, next) => {
  try {
    const id = req.params.identifier.trim();
    const issue = await Issue.findOne({
      $or: [{ complaintId: id.toUpperCase() }, { trackingToken: id }],
    })
      .populate('departmentId', 'name shortName code color')
      .populate('wardId', 'name zone code')
      .lean();

    if (!issue) throw new NotFoundError('No complaint found with that ID or tracking code.');

    const [activities, evidence] = await Promise.all([
      ComplaintActivity.find({ issueId: issue._id, isPublicVisible: true })
        .select('action previousStatus newStatus note actorRole createdAt')
        .sort({ createdAt: 1 })
        .lean(),
      RepairEvidence.find({ issueId: issue._id, status: 'approved' })
        .select('beforeImageUrl afterImages workNotes createdAt status')
        .lean(),
    ]);

    sendSuccess(res, {
      issue: sanitizeIssueForPublic(issue as unknown as Record<string, unknown>),
      timeline: activities,
      approvedEvidence: evidence,
    });
  } catch (err) {
    next(err);
  }
});

// Nearby active issues (geospatial 2dsphere)
issueRouter.get('/nearby', optionalAuth, async (req, res, next) => {
  try {
    const lng = Number(req.query.lng ?? 73.8567);
    const lat = Number(req.query.lat ?? 18.5204);
    const radius = Math.min(10000, Math.max(50, Number(req.query.radius ?? 2000)));
    const isStaff = req.user?.role === 'officer' || req.user?.role === 'admin';

    const docs = await Issue.find({
      status: { $in: ACTIVE_ISSUE_STATUSES },
      location: {
        $nearSphere: {
          $geometry: { type: 'Point', coordinates: [lng, lat] },
          $maxDistance: radius,
        },
      },
    })
      .populate('departmentId', 'name shortName code color')
      .limit(40)
      .lean();

    sendSuccess(
      res,
      isStaff
        ? docs
        : docs.map((d) => sanitizeIssueForPublic(d as unknown as Record<string, unknown>))
    );
  } catch (err) {
    next(err);
  }
});

// Duplicate detection pre-check
issueRouter.post('/duplicates', optionalAuth, validateBody(duplicateCheckSchema), async (req, res, next) => {
  try {
    const result = await detectPotentialDuplicates(req.body);
    sendSuccess(res, result);
  } catch (err) {
    next(err);
  }
});

// List issues with filters, sorting, pagination (staff gets full fields; citizens/public get privacy-safe fields)
issueRouter.get('/', optionalAuth, async (req, res, next) => {
  try {
    const role = req.user?.role;
    const isStaff = role === 'officer' || role === 'admin';
    const filter = buildFilterQuery(req.query as Record<string, unknown>, isStaff);

    if (req.query.mine === 'true' && req.user) {
      filter.createdBy = req.user._id;
    }
    if (req.query.assignedToMe === 'true' && req.user) {
      filter.assignedWorkerId = req.user._id;
    }

    const page = Math.max(1, Number(req.query.page ?? 1));
    const limit = Math.min(500, Math.max(1, Number(req.query.limit ?? 25)));
    const sortMap: Record<string, Record<string, 1 | -1>> = {
      priority: { priorityScore: -1, createdAt: -1 },
      newest: { createdAt: -1 },
      oldest: { createdAt: 1 },
      support: { uniqueSupportCount: -1, priorityScore: -1 },
      sla: { slaDeadline: 1 },
    };
    const sort = sortMap[String(req.query.sort ?? 'priority')] ?? sortMap.priority;

    const [docs, total] = await Promise.all([
      Issue.find(filter)
        .sort(sort)
        .skip((page - 1) * limit)
        .limit(limit)
        .populate('departmentId', 'name shortName code color')
        .populate('assignedWorkerId', isStaff ? 'name email phone' : 'name')
        .populate('wardId', 'name code zone')
        .lean(),
      Issue.countDocuments(filter),
    ]);

    const items = isStaff || req.query.mine === 'true' || req.query.assignedToMe === 'true'
      ? docs
      : docs.map((d) => sanitizeIssueForPublic(d as unknown as Record<string, unknown>));

    sendSuccess(res, items, 200, {
      page,
      limit,
      total,
      totalPages: Math.ceil(total / limit),
      isDemo: true,
    });
  } catch (err) {
    next(err);
  }
});

// CSV export for authorized staff
issueRouter.get('/export/csv', requireAuth, requireRole('officer', 'admin'), async (req, res, next) => {
  try {
    const filter = buildFilterQuery(req.query as Record<string, unknown>, true);
    const docs = await Issue.find(filter)
      .sort({ priorityScore: -1 })
      .limit(1000)
      .populate('departmentId', 'name')
      .populate('assignedWorkerId', 'name')
      .lean();

    const headers = [
      'Complaint ID',
      'Title',
      'Category',
      'Ward',
      'Address',
      'Priority Score',
      'Priority Level',
      'Status',
      'Unique Supporters',
      'Department',
      'Assigned Worker',
      'SLA Breached',
      'Created At',
    ];
    const rows = docs.map((d) => [
      d.complaintId,
      d.title,
      d.category,
      d.wardName ?? '',
      d.address,
      d.priorityScore,
      d.priorityLevel,
      d.status,
      d.uniqueSupportCount,
      (d.departmentId as { name?: string } | undefined)?.name ?? '',
      (d.assignedWorkerId as { name?: string } | undefined)?.name ?? '',
      d.slaBreached ? 'Yes' : 'No',
      new Date(d.createdAt).toISOString(),
    ]);
    const csv = [headers, ...rows].map((r) => r.map(escapeCsvCell).join(',')).join('\n');

    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="civicsense-complaints.csv"');
    res.send(csv);
  } catch (err) {
    next(err);
  }
});

// Bulk assign issues (officer/admin)
issueRouter.post('/bulk-assign', requireAuth, requireRole('officer', 'admin'), async (req, res, next) => {
  try {
    const { issueIds, departmentId, workerId, note } = req.body as {
      issueIds: string[];
      departmentId?: string;
      workerId?: string;
      note?: string;
    };
    if (!Array.isArray(issueIds) || issueIds.length === 0) {
      throw new ValidationError('Select at least one complaint to assign.');
    }

    const updated = [];
    for (const id of issueIds.slice(0, 50)) {
      const issue = await Issue.findById(id);
      if (!issue) continue;
      const prevStatus = issue.status;
      if (departmentId) issue.departmentId = departmentId as unknown as typeof issue.departmentId;
      if (workerId) issue.assignedWorkerId = workerId as unknown as typeof issue.assignedWorkerId;
      if (['reported', 'under_review', 'reopened'].includes(issue.status)) {
        issue.status = 'assigned';
      }
      issue.assignedAt = new Date();
      await issue.save();

      await ComplaintActivity.create({
        issueId: issue._id,
        actorId: req.user!._id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        action: 'Bulk Assignment',
        previousStatus: prevStatus,
        newStatus: issue.status,
        note: note ?? 'Assigned in bulk by officer.',
      });
      updated.push(issue.complaintId);
    }

    if (workerId) {
      await notifyUser({
        recipientId: workerId,
        type: 'issue_assigned',
        title: `${updated.length} task(s) assigned`,
        message: `You were assigned: ${updated.slice(0, 3).join(', ')}${updated.length > 3 ? '...' : ''}`,
        link: '/worker/tasks',
        severity: 'info',
      });
    }

    emitToStaff('issues:updated', { action: 'bulk_assign', count: updated.length });
    sendSuccess(res, { updatedCount: updated.length, complaintIds: updated });
  } catch (err) {
    next(err);
  }
});

// Create issue (authenticated users, with idempotency protection)
issueRouter.post('/', requireAuth, validateBody(createIssueSchema), async (req, res, next) => {
  try {
    const body = req.body;

    if (body.idempotencyKey) {
      const existingByKey = await Issue.findOne({ idempotencyKey: body.idempotencyKey });
      if (existingByKey) {
        return sendSuccess(res, { issue: existingByKey, deduplicated: true }, 200);
      }
    }

    const ward =
      body.wardId
        ? await Ward.findById(body.wardId).lean()
        : await findWardForLocation(body.lng, body.lat);

    const deptCode = CATEGORY_TO_DEPARTMENT_CODE[body.category as IssueCategory] ?? 'ROADS';
    const dept = await Department.findOne({ code: deptCode }).lean();

    const priorityComputed = await computePriorityForLocation({
      lng: body.lng,
      lat: body.lat,
      category: body.category as IssueCategory,
      severity: body.severity,
      uniqueSupportCount: 1,
      title: body.title,
      description: body.description,
      electricalHazardFlag: body.electricalHazardFlag,
      wardId: ward ? String(ward._id) : undefined,
    });

    const createdAt = new Date();
    const slaDeadline = new Date(createdAt.getTime() + priorityComputed.slaHours * 3600 * 1000);

    const issue = await Issue.create({
      complaintId: generateComplaintId(),
      trackingToken: generateTrackingToken(),
      idempotencyKey: body.idempotencyKey || undefined,
      title: body.title,
      description: body.description,
      category: body.category,
      location: { type: 'Point', coordinates: [body.lng, body.lat] },
      publicLocation: { type: 'Point', coordinates: generalizeCoords(body.lng, body.lat) },
      address: body.address,
      landmark: body.landmark,
      wardId: ward?._id,
      wardName: ward?.name ?? 'Pune',
      images: (body.images ?? []).map((img: { url: string; publicId?: string; caption?: string; isSample?: boolean }) => ({
        ...img,
        uploadedAt: createdAt.toISOString(),
        metadataStripped: true,
      })),
      severity: body.severity,
      priorityScore: priorityComputed.breakdown.score,
      priorityLevel: priorityComputed.breakdown.level,
      priorityBreakdown: priorityComputed.breakdown,
      electricalHazardFlag: Boolean(body.electricalHazardFlag),
      uniqueSupportCount: 1,
      status: priorityComputed.breakdown.safetyOverrideApplied ? 'under_review' : 'reported',
      departmentId: dept?._id,
      createdBy: req.user!._id,
      isAnonymousPublic: body.isAnonymousPublic !== false,
      slaDeadline,
      slaHours: priorityComputed.slaHours,
      slaBreached: false,
      recurrenceInformation: {
        nearbyCount90d: priorityComputed.recurrence.count,
        isRecurring: priorityComputed.recurrence.count >= 2,
        lastSimilarDate: priorityComputed.recurrence.lastSimilarDate,
        relatedIssueIds: priorityComputed.recurrence.relatedIssueIds,
        clusterKey: `${ward?.name ?? 'Pune'}-${body.category}`,
      },
      nearestEssentialService: priorityComputed.nearestService ?? undefined,
      emergencyCorridorImpact: priorityComputed.corridorImpact
        ? {
            corridorName: priorityComputed.corridorImpact.corridorName,
            distanceMeters: priorityComputed.corridorImpact.distanceMeters,
            isAffected: priorityComputed.corridorImpact.isAffected,
          }
        : undefined,
      estimatedPopulationAffected: priorityComputed.estimatedPopulationAffected,
      aiMetadata: body.aiSuggestedCategory
        ? { suggestedCategory: body.aiSuggestedCategory, requiresHumanReview: true }
        : undefined,
      dataSource: 'citizen_report',
      isDemo: false,
    });

    await Promise.all([
      CitizenReport.create({
        issueId: issue._id,
        reporterId: req.user!._id,
        reportType: 'initial',
        title: issue.title,
        description: issue.description,
        category: issue.category,
        location: issue.location,
        images: issue.images,
      }),
      Support.create({ issueId: issue._id, userId: req.user!._id }),
      ComplaintActivity.create({
        issueId: issue._id,
        actorId: req.user!._id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        action: priorityComputed.breakdown.safetyOverrideApplied
          ? 'Submitted & Flagged by Safety Override'
          : 'Complaint Submitted',
        newStatus: issue.status,
        note: priorityComputed.breakdown.safetyOverrideReason ?? body.description,
      }),
      PriorityHistory.create({
        issueId: issue._id,
        previousScore: 0,
        newScore: issue.priorityScore,
        previousLevel: issue.priorityLevel,
        newLevel: issue.priorityLevel,
        reason: priorityComputed.breakdown.safetyOverrideApplied
          ? priorityComputed.breakdown.safetyOverrideReason!
          : 'Initial dynamic priority calculated on submission.',
        triggerType: 'initial',
        actorId: req.user!._id,
        breakdownSnapshot: priorityComputed.breakdown,
      }),
    ]);

    await notifyOfficersAndAdmins({
      type: issue.priorityLevel === 'critical' ? 'critical_alert' : 'issue_created',
      title:
        issue.priorityLevel === 'critical'
          ? `Critical issue: ${issue.complaintId}`
          : `New issue reported: ${issue.complaintId}`,
      message: `${issue.title} (${issue.wardName}, Priority ${issue.priorityScore}/100).`,
      issueId: issue._id,
      complaintId: issue.complaintId,
      link: `/officer/complaints/${issue._id}`,
      severity: issue.priorityLevel === 'critical' ? 'critical' : 'info',
    });

    emitToStaff('issue:created', {
      issueId: String(issue._id),
      complaintId: issue.complaintId,
      priorityScore: issue.priorityScore,
      priorityLevel: issue.priorityLevel,
      wardName: issue.wardName,
      title: issue.title,
    });
    emitToPublic('metrics:updated', { type: 'issue_created' });

    sendSuccess(
      res,
      {
        issue,
        trackingUrl: `/track?id=${issue.complaintId}`,
      },
      201
    );
  } catch (err) {
    next(err);
  }
});

// Get single issue details with timeline, priority history, evidence, feedback
issueRouter.get('/:id', optionalAuth, async (req, res, next) => {
  try {
    const id = String(req.params.id);
    const isObjectId = /^[0-9a-fA-F]{24}$/.test(id);
    const issue = await Issue.findOne(
      isObjectId ? { _id: id } : { complaintId: id.toUpperCase() }
    )
      .populate('departmentId', 'name shortName code color contactEmail')
      .populate('wardId', 'name code zone populationEstimate drainageVulnerability monsoonRiskLevel')
      .populate('assignedWorkerId', 'name email phone')
      .populate('createdBy', 'name role locality')
      .lean();

    if (!issue) throw new NotFoundError('Complaint not found.');

    const role = req.user?.role;
    const isStaff = role === 'officer' || role === 'admin';
    const isOwner = req.user && String((issue.createdBy as { _id?: unknown })?._id ?? issue.createdBy) === String(req.user._id);
    const isAssignedWorker = req.user && String((issue.assignedWorkerId as { _id?: unknown })?._id ?? issue.assignedWorkerId) === String(req.user._id);

    const [timeline, priorityHistory, evidence, feedback, userSupport, linkedReports] = await Promise.all([
      ComplaintActivity.find({
        issueId: issue._id,
        ...(isStaff ? {} : { isPublicVisible: true }),
      })
        .sort({ createdAt: 1 })
        .lean(),
      PriorityHistory.find({ issueId: issue._id }).sort({ createdAt: 1 }).lean(),
      RepairEvidence.find({
        issueId: issue._id,
        ...(isStaff || isAssignedWorker ? {} : { status: 'approved' }),
      })
        .populate('workerId', 'name')
        .sort({ createdAt: -1 })
        .lean(),
      Feedback.find({ issueId: issue._id }).select('rating comment confirmedResolved createdAt').lean(),
      req.user ? Support.findOne({ issueId: issue._id, userId: req.user._id }).lean() : Promise.resolve(null),
      isStaff ? CitizenReport.find({ issueId: issue._id }).populate('reporterId', 'name').lean() : Promise.resolve([]),
    ]);

    const responseIssue =
      isStaff || isOwner || isAssignedWorker
        ? {
            ...issue,
            createdBy: isStaff
              ? issue.createdBy
              : { name: isOwner ? (req.user?.name ?? 'You') : 'Citizen Reporter' },
          }
        : sanitizeIssueForPublic(issue as unknown as Record<string, unknown>);

    sendSuccess(res, {
      issue: responseIssue,
      hasSupported: Boolean(userSupport),
      timeline,
      priorityHistory,
      evidence,
      feedback,
      linkedReports,
    });
  } catch (err) {
    next(err);
  }
});

// Support existing issue (unique per citizen account, prevents spam inflation & recalculates priority!)
issueRouter.post('/:id/support', requireAuth, async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.id);
    if (!issue) throw new NotFoundError('Complaint not found.');

    const existing = await Support.findOne({ issueId: issue._id, userId: req.user!._id });
    if (existing) {
      throw new ConflictError('You have already supported this issue. Duplicate votes do not inflate priority.');
    }

    await Support.create({
      issueId: issue._id,
      userId: req.user!._id,
      note: typeof req.body.note === 'string' ? req.body.note.slice(0, 400) : undefined,
    });

    // Optional attached additional evidence from duplicate flow
    if (Array.isArray(req.body.images) && req.body.images.length > 0) {
      await CitizenReport.create({
        issueId: issue._id,
        reporterId: req.user!._id,
        reportType: 'additional_evidence',
        title: `Additional evidence for ${issue.complaintId}`,
        description: typeof req.body.note === 'string' && req.body.note.trim() ? req.body.note.trim() : 'Citizen supported and attached supporting photo.',
        category: issue.category,
        location: issue.location,
        images: req.body.images.slice(0, 3).map((i: { url: string; caption?: string }) => ({
          url: i.url,
          caption: i.caption,
          uploadedAt: new Date().toISOString(),
        })),
      });
    }

    // Atomic recount from Support collection to prevent race conditions
    const count = await Support.countDocuments({ issueId: issue._id });
    const prevScore = issue.priorityScore;
    issue.uniqueSupportCount = Math.max(count, issue.uniqueSupportCount + 1);

    const { breakdown } = await recalculateAndSaveIssuePriority(
      issue,
      'support_added',
      `Unique citizen support increased to ${issue.uniqueSupportCount} (${req.user!.name}).`,
      String(req.user!._id)
    );

    await ComplaintActivity.create({
      issueId: issue._id,
      actorId: req.user!._id,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: 'Citizen Supported Existing Issue',
      note: `Unique supporters: ${issue.uniqueSupportCount}. Priority score updated ${prevScore} → ${issue.priorityScore}.`,
    });

    await notifyOfficersAndAdmins({
      type: issue.priorityLevel === 'critical' ? 'critical_alert' : 'priority_changed',
      title: `Priority updated: ${issue.complaintId} (${prevScore} → ${issue.priorityScore})`,
      message: `${issue.uniqueSupportCount} unique citizens now support "${issue.title}".`,
      issueId: issue._id,
      complaintId: issue.complaintId,
      link: `/officer/complaints/${issue._id}`,
      severity: issue.priorityLevel === 'critical' ? 'critical' : 'warning',
    });

    emitToStaff('issue:priority_updated', {
      issueId: String(issue._id),
      complaintId: issue.complaintId,
      previousScore: prevScore,
      newScore: issue.priorityScore,
      priorityLevel: issue.priorityLevel,
      uniqueSupportCount: issue.uniqueSupportCount,
    });
    emitToPublic('metrics:updated', { type: 'support_added', issueId: String(issue._id) });

    sendSuccess(res, {
      uniqueSupportCount: issue.uniqueSupportCount,
      previousScore: prevScore,
      priorityScore: issue.priorityScore,
      priorityLevel: issue.priorityLevel,
      priorityBreakdown: breakdown,
    });
  } catch (err) {
    next(err);
  }
});

// Status transition (state machine enforced server-side)
issueRouter.patch('/:id/status', requireAuth, validateBody(updateIssueStatusSchema), async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.id);
    if (!issue) throw new NotFoundError('Complaint not found.');

    const role = req.user!.role;
    const targetStatus = req.body.status as IssueStatus;

    if (role === 'citizen') {
      throw new ForbiddenError('Citizens cannot directly change complaint status. Use reopen or feedback instead.');
    }
    if (role === 'worker') {
      if (String(issue.assignedWorkerId) !== String(req.user!._id)) {
        throw new ForbiddenError('You can only update tasks assigned to you.');
      }
      if (!['in_progress', 'awaiting_verification'].includes(targetStatus)) {
        throw new ForbiddenError('Field workers may only start work (in_progress) or submit for verification.');
      }
    }
    // Only officer/admin can approve resolution
    if (targetStatus === 'resolved' && role !== 'officer' && role !== 'admin') {
      throw new ForbiddenError('Only authorized officers may mark a complaint as resolved.');
    }

    const allowedNext = ALLOWED_STATUS_TRANSITIONS[issue.status] ?? [];
    if (issue.status !== targetStatus && !allowedNext.includes(targetStatus)) {
      throw new ValidationError(
        `Invalid status transition from "${issue.status}" to "${targetStatus}". Allowed next states: ${allowedNext.join(', ')}.`
      );
    }

    const prevStatus = issue.status;
    issue.status = targetStatus;
    if (targetStatus === 'in_progress' && !issue.inProgressAt) issue.inProgressAt = new Date();
    if (targetStatus === 'resolved') issue.resolvedAt = new Date();
    if (targetStatus === 'closed') issue.closedAt = new Date();
    if (targetStatus === 'reopened') {
      issue.reopenedCount += 1;
      issue.resolvedAt = undefined;
    }
    await issue.save();

    await ComplaintActivity.create({
      issueId: issue._id,
      actorId: req.user!._id,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: `Status Changed to ${targetStatus.replace(/_/g, ' ')}`,
      previousStatus: prevStatus,
      newStatus: targetStatus,
      note: req.body.note,
      reason: req.body.reason,
    });

    await notifyUser({
      recipientId: issue.createdBy,
      type: 'status_updated',
      title: `Update on ${issue.complaintId}`,
      message: `Status moved from ${prevStatus.replace(/_/g, ' ')} to ${targetStatus.replace(/_/g, ' ')}.${req.body.note ? ` Note: ${req.body.note}` : ''}`,
      issueId: issue._id,
      complaintId: issue.complaintId,
      link: `/citizen/complaints/${issue._id}`,
      severity: targetStatus === 'resolved' ? 'success' : 'info',
    });

    emitToStaff('issue:status_updated', {
      issueId: String(issue._id),
      complaintId: issue.complaintId,
      previousStatus: prevStatus,
      newStatus: targetStatus,
    });
    emitToPublic('metrics:updated', { type: 'status_updated' });

    sendSuccess(res, issue);
  } catch (err) {
    next(err);
  }
});

// Assign department & field worker
issueRouter.post('/:id/assign', requireAuth, requireRole('officer', 'admin'), validateBody(assignIssueSchema), async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.id);
    if (!issue) throw new NotFoundError('Complaint not found.');

    const prevStatus = issue.status;
    if (req.body.departmentId) {
      issue.departmentId = req.body.departmentId;
    }
    let workerName = '';
    if (req.body.workerId) {
      const worker = await User.findById(req.body.workerId);
      if (!worker || worker.role !== 'worker') {
        throw new ValidationError('Assigned user must be a valid field worker account.');
      }
      issue.assignedWorkerId = worker._id;
      workerName = worker.name;
      if (!issue.departmentId && worker.departmentId) {
        issue.departmentId = worker.departmentId;
      }
    }

    if (['reported', 'under_review', 'reopened'].includes(issue.status)) {
      issue.status = 'assigned';
    }
    issue.assignedAt = new Date();
    await issue.save();

    if (issue.departmentId) {
      await Assignment.create({
        issueId: issue._id,
        departmentId: issue.departmentId,
        workerId: issue.assignedWorkerId,
        assignedBy: req.user!._id,
        status: 'active',
        note: req.body.note,
        dueAt: req.body.dueAt ? new Date(req.body.dueAt) : issue.slaDeadline,
      });
    }

    await ComplaintActivity.create({
      issueId: issue._id,
      actorId: req.user!._id,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: workerName ? `Assigned to ${workerName}` : 'Department Updated',
      previousStatus: prevStatus,
      newStatus: issue.status,
      note: req.body.note,
    });

    if (issue.assignedWorkerId) {
      await notifyUser({
        recipientId: issue.assignedWorkerId,
        type: 'issue_assigned',
        title: `New task assigned: ${issue.complaintId}`,
        message: `${issue.title} (${issue.wardName}, Priority ${issue.priorityScore}/100).`,
        issueId: issue._id,
        complaintId: issue.complaintId,
        link: `/worker/tasks/${issue._id}`,
        severity: issue.priorityLevel === 'critical' ? 'critical' : 'info',
      });
    }
    await notifyUser({
      recipientId: issue.createdBy,
      type: 'status_updated',
      title: `Work assigned for ${issue.complaintId}`,
      message: `Your complaint has been assigned to a field crew.`,
      issueId: issue._id,
      complaintId: issue.complaintId,
      link: `/citizen/complaints/${issue._id}`,
    });

    emitToStaff('issue:assigned', { issueId: String(issue._id), complaintId: issue.complaintId, workerName });
    sendSuccess(res, issue);
  } catch (err) {
    next(err);
  }
});

// Override priority with mandatory documented reason & audit log
issueRouter.post('/:id/priority', requireAuth, requireRole('officer', 'admin'), validateBody(overridePrioritySchema), async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.id);
    if (!issue) throw new NotFoundError('Complaint not found.');

    const prevScore = issue.priorityScore;
    await recalculateAndSaveIssuePriority(
      issue,
      'manual_override',
      `Manual officer override: ${req.body.reason}`,
      String(req.user!._id),
      { score: req.body.score, reason: req.body.reason }
    );

    await Promise.all([
      ComplaintActivity.create({
        issueId: issue._id,
        actorId: req.user!._id,
        actorName: req.user!.name,
        actorRole: req.user!.role,
        action: 'Priority Overridden',
        note: `Score changed ${prevScore} → ${issue.priorityScore}. Reason: ${req.body.reason}`,
      }),
      AuditLog.create({
        actorId: req.user!._id,
        actorEmail: req.user!.email,
        actorRole: req.user!.role,
        action: 'PRIORITY_MANUAL_OVERRIDE',
        resourceType: 'issue',
        resourceId: String(issue._id),
        details: { complaintId: issue.complaintId, prevScore, newScore: issue.priorityScore, reason: req.body.reason },
      }),
    ]);

    emitToStaff('issue:priority_updated', {
      issueId: String(issue._id),
      complaintId: issue.complaintId,
      previousScore: prevScore,
      newScore: issue.priorityScore,
      priorityLevel: issue.priorityLevel,
    });
    sendSuccess(res, issue);
  } catch (err) {
    next(err);
  }
});

// Get complaint history (activity + priority)
issueRouter.get('/:id/history', optionalAuth, async (req, res, next) => {
  try {
    const isStaff = req.user?.role === 'officer' || req.user?.role === 'admin';
    const [timeline, priorityHistory] = await Promise.all([
      ComplaintActivity.find({ issueId: req.params.id, ...(isStaff ? {} : { isPublicVisible: true }) })
        .sort({ createdAt: 1 })
        .lean(),
      PriorityHistory.find({ issueId: req.params.id }).sort({ createdAt: 1 }).lean(),
    ]);
    sendSuccess(res, { timeline, priorityHistory });
  } catch (err) {
    next(err);
  }
});

// Field worker submits repair evidence -> awaiting_verification + AI review
issueRouter.post('/:id/evidence', requireAuth, requireRole('worker', 'officer', 'admin'), async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.id);
    if (!issue) throw new NotFoundError('Complaint not found.');

    if (
      req.user!.role === 'worker' &&
      String(issue.assignedWorkerId) !== String(req.user!._id)
    ) {
      throw new ForbiddenError('Only the assigned worker may submit repair evidence.');
    }

    const workNotes = typeof req.body.workNotes === 'string' ? req.body.workNotes.trim() : '';
    const afterImages = Array.isArray(req.body.afterImages) ? req.body.afterImages : [];
    if (workNotes.length < 5) {
      throw new ValidationError('Please add work notes describing the repair completed.');
    }
    if (afterImages.length === 0) {
      throw new ValidationError('At least one completion photograph is required.');
    }

    const beforeUrl = issue.images?.[0]?.url;
    const afterUrl = afterImages[0]?.url;
    const [beforeBytes, afterBytes] = await Promise.all([
      beforeUrl ? loadImageBytesForAi(beforeUrl) : Promise.resolve(null),
      afterUrl ? loadImageBytesForAi(afterUrl) : Promise.resolve(null),
    ]);

    const aiAssessment = await analyzeRepairComparison({
      beforeBuffer: beforeBytes?.buffer,
      beforeMime: beforeBytes?.mimeType,
      afterBuffer: afterBytes?.buffer,
      afterMime: afterBytes?.mimeType,
      beforeUrl,
      afterUrl,
      category: issue.category,
      workNotes,
    });

    const evidence = await RepairEvidence.create({
      issueId: issue._id,
      workerId: req.user!._id,
      beforeImageUrl: beforeUrl,
      afterImages: afterImages.map((img: { url: string; caption?: string; isSample?: boolean }) => ({
        url: img.url,
        caption: img.caption ?? 'After repair photograph',
        uploadedAt: new Date().toISOString(),
        isSample: Boolean(img.isSample),
        metadataStripped: true,
      })),
      workNotes,
      materialsUsed: typeof req.body.materialsUsed === 'string' ? req.body.materialsUsed.slice(0, 400) : undefined,
      capturedLocation:
        typeof req.body.lng === 'number' && typeof req.body.lat === 'number'
          ? { type: 'Point', coordinates: [req.body.lng, req.body.lat] }
          : issue.location,
      aiAssessment,
      status: 'submitted',
    });

    const prevStatus = issue.status;
    issue.status = 'awaiting_verification';
    issue.verificationStatus = 'submitted';
    await issue.save();

    await ComplaintActivity.create({
      issueId: issue._id,
      actorId: req.user!._id,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: 'Repair Evidence Submitted for Verification',
      previousStatus: prevStatus,
      newStatus: 'awaiting_verification',
      note: workNotes,
      evidenceUrls: afterImages.map((i: { url: string }) => i.url),
    });

    await notifyOfficersAndAdmins({
      type: 'verification_submitted',
      title: `Verification ready: ${issue.complaintId}`,
      message: `${req.user!.name} uploaded repair completion photos for "${issue.title}".`,
      issueId: issue._id,
      complaintId: issue.complaintId,
      link: `/officer/verification`,
      severity: 'warning',
    });

    emitToStaff('verification:submitted', { issueId: String(issue._id), complaintId: issue.complaintId });
    sendSuccess(res, { evidence, issue }, 201);
  } catch (err) {
    next(err);
  }
});

// Human Officer approves/rejects/requests more evidence (AI NEVER auto-closes!)
issueRouter.post('/:id/verify', requireAuth, requireRole('officer', 'admin'), validateBody(verifyRepairSchema), async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.id);
    if (!issue) throw new NotFoundError('Complaint not found.');

    const evidence = req.body.repairEvidenceId
      ? await RepairEvidence.findById(req.body.repairEvidenceId)
      : await RepairEvidence.findOne({ issueId: issue._id }).sort({ createdAt: -1 });
    if (!evidence) {
      throw new NotFoundError('No repair evidence found to review for this complaint.');
    }

    const decision = req.body.decision as 'approved' | 'rejected' | 'needs_more_evidence';
    evidence.status = decision;
    await evidence.save();

    const verification = await Verification.create({
      issueId: issue._id,
      repairEvidenceId: evidence._id,
      reviewerId: req.user!._id,
      decision,
      notes: req.body.notes,
      aiAssessmentSnapshot: evidence.aiAssessment,
    });

    const prevStatus = issue.status;
    issue.verificationStatus = decision;
    if (decision === 'approved') {
      issue.status = 'resolved';
      issue.resolvedAt = new Date();
      issue.slaBreached = Boolean(issue.slaDeadline && issue.resolvedAt.getTime() > issue.slaDeadline.getTime());
      await Assignment.updateMany(
        { issueId: issue._id, status: { $in: ['active', 'in_progress'] } },
        { $set: { status: 'completed', completedAt: new Date() } }
      );
    } else {
      issue.status = 'in_progress';
    }
    await issue.save();

    await ComplaintActivity.create({
      issueId: issue._id,
      actorId: req.user!._id,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action:
        decision === 'approved'
          ? 'Repair Approved & Resolved'
          : decision === 'rejected'
            ? 'Repair Rejected'
            : 'More Repair Evidence Requested',
      previousStatus: prevStatus,
      newStatus: issue.status,
      note: req.body.notes,
    });

    await AuditLog.create({
      actorId: req.user!._id,
      actorEmail: req.user!.email,
      actorRole: req.user!.role,
      action: `REPAIR_VERIFICATION_${decision.toUpperCase()}`,
      resourceType: 'issue',
      resourceId: String(issue._id),
      details: { complaintId: issue.complaintId, decision, notes: req.body.notes },
    });

    // Notify citizen and worker
    await notifyUser({
      recipientId: issue.createdBy,
      type: 'verification_decision',
      title:
        decision === 'approved'
          ? `Issue resolved: ${issue.complaintId}`
          : `Repair under rework: ${issue.complaintId}`,
      message:
        decision === 'approved'
          ? `Repair evidence was verified and approved by a municipal officer. You can view before/after photos and rate the repair.`
          : `The officer requested rework before final approval: ${req.body.notes}`,
      issueId: issue._id,
      complaintId: issue.complaintId,
      link: `/citizen/complaints/${issue._id}`,
      severity: decision === 'approved' ? 'success' : 'warning',
    });
    if (issue.assignedWorkerId) {
      await notifyUser({
        recipientId: issue.assignedWorkerId,
        type: 'verification_decision',
        title: `Verification ${decision.replace(/_/g, ' ')}: ${issue.complaintId}`,
        message: req.body.notes,
        issueId: issue._id,
        complaintId: issue.complaintId,
        link: `/worker/tasks/${issue._id}`,
        severity: decision === 'approved' ? 'success' : 'warning',
      });
    }

    emitToStaff('verification:decided', { issueId: String(issue._id), decision });
    emitToPublic('metrics:updated', { type: 'issue_resolved' });
    sendSuccess(res, { verification, issue });
  } catch (err) {
    next(err);
  }
});

// Reopen unresolved complaint (citizen owner or officer/admin)
issueRouter.post('/:id/reopen', requireAuth, validateBody(reopenIssueSchema), async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.id);
    if (!issue) throw new NotFoundError('Complaint not found.');

    const isOwner = String(issue.createdBy) === String(req.user!._id);
    const isStaff = req.user!.role === 'officer' || req.user!.role === 'admin';
    if (!isOwner && !isStaff) {
      throw new ForbiddenError('Only the reporter or an officer may reopen this complaint.');
    }

    const prevStatus = issue.status;
    issue.status = 'reopened';
    issue.reopenedCount += 1;
    issue.verificationStatus = 'pending';
    issue.resolvedAt = undefined;
    await issue.save();

    await ComplaintActivity.create({
      issueId: issue._id,
      actorId: req.user!._id,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: 'Complaint Reopened',
      previousStatus: prevStatus,
      newStatus: 'reopened',
      reason: req.body.reason,
    });

    await notifyOfficersAndAdmins({
      type: 'issue_reopened',
      title: `Complaint reopened: ${issue.complaintId}`,
      message: `Reason: ${req.body.reason}`,
      issueId: issue._id,
      complaintId: issue.complaintId,
      link: `/officer/complaints/${issue._id}`,
      severity: 'warning',
    });

    emitToStaff('issue:reopened', { issueId: String(issue._id), complaintId: issue.complaintId });
    emitToPublic('metrics:updated', { type: 'issue_reopened' });
    sendSuccess(res, issue);
  } catch (err) {
    next(err);
  }
});

// Citizen feedback after resolution
issueRouter.post('/:id/feedback', requireAuth, validateBody(feedbackSchema), async (req, res, next) => {
  try {
    const issue = await Issue.findById(req.params.id);
    if (!issue) throw new NotFoundError('Complaint not found.');
    if (!['resolved', 'closed'].includes(issue.status)) {
      throw new ValidationError('Feedback can only be submitted after resolution is verified.');
    }

    const fb = await Feedback.findOneAndUpdate(
      { issueId: issue._id, userId: req.user!._id },
      {
        $set: {
          rating: req.body.rating,
          comment: req.body.comment,
          confirmedResolved: req.body.confirmedResolved,
        },
      },
      { upsert: true, new: true }
    );

    if (req.body.confirmedResolved && issue.status === 'resolved') {
      issue.status = 'closed';
      issue.closedAt = new Date();
      await issue.save();
    }

    sendSuccess(res, fb, 201);
  } catch (err) {
    next(err);
  }
});

// Officer merges duplicate into canonical issue (or unmerges)
issueRouter.post('/:id/merge', requireAuth, requireRole('officer', 'admin'), async (req, res, next) => {
  try {
    const { canonicalIssueId } = req.body as { canonicalIssueId: string };
    const [dup, canonical] = await Promise.all([
      Issue.findById(req.params.id),
      Issue.findById(canonicalIssueId),
    ]);
    if (!dup || !canonical) throw new NotFoundError('Source or canonical issue not found.');
    if (String(dup._id) === String(canonical._id)) throw new ValidationError('Cannot merge an issue with itself.');

    dup.status = 'duplicate';
    dup.canonicalIssueId = canonical._id;
    await dup.save();

    await Support.updateOne(
      { issueId: canonical._id, userId: dup.createdBy },
      { $setOnInsert: { issueId: canonical._id, userId: dup.createdBy, note: `Merged from ${dup.complaintId}` } },
      { upsert: true }
    );
    canonical.uniqueSupportCount = await Support.countDocuments({ issueId: canonical._id });
    await recalculateAndSaveIssuePriority(
      canonical,
      'support_added',
      `Merged duplicate ${dup.complaintId} into canonical complaint.`,
      String(req.user!._id)
    );

    await ComplaintActivity.create({
      issueId: canonical._id,
      actorId: req.user!._id,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: 'Duplicate Merged',
      note: `Linked ${dup.complaintId} as duplicate; support count now ${canonical.uniqueSupportCount}.`,
    });

    sendSuccess(res, { canonical, duplicate: dup });
  } catch (err) {
    next(err);
  }
});

issueRouter.post('/:id/unmerge', requireAuth, requireRole('officer', 'admin'), async (req, res, next) => {
  try {
    const dup = await Issue.findById(req.params.id);
    if (!dup || dup.status !== 'duplicate') throw new ValidationError('Issue is not currently marked as a duplicate.');
    dup.status = 'under_review';
    dup.canonicalIssueId = undefined;
    await dup.save();

    await ComplaintActivity.create({
      issueId: dup._id,
      actorId: req.user!._id,
      actorName: req.user!.name,
      actorRole: req.user!.role,
      action: 'Duplicate Unmerged',
      note: 'Restored to under_review by officer.',
    });

    sendSuccess(res, dup);
  } catch (err) {
    next(err);
  }
});
