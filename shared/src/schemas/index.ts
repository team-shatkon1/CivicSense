import { z } from 'zod';
import { ISSUE_CATEGORIES } from '../constants/index.js';

export const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120).toLowerCase(),
  password: z.string().min(8).max(128),
  phone: z.string().trim().max(20).optional(),
  locality: z.string().trim().max(100).optional(),
});

export const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1),
});

export const demoLoginSchema = z.object({
  role: z.enum(['citizen', 'officer', 'worker', 'admin']),
});

export const createIssueSchema = z.object({
  title: z.string().trim().min(4).max(140),
  description: z.string().trim().min(8).max(2000),
  category: z.enum(ISSUE_CATEGORIES as [string, ...string[]]),
  severity: z.coerce.number().int().min(1).max(5).default(3),
  lng: z.coerce.number().min(-180).max(180),
  lat: z.coerce.number().min(-90).max(90),
  address: z.string().trim().min(3).max(260),
  landmark: z.string().trim().max(140).optional(),
  wardId: z.string().optional(),
  isAnonymousPublic: z.boolean().optional().default(true),
  electricalHazardFlag: z.boolean().optional().default(false),
  idempotencyKey: z.string().max(100).optional(),
  images: z
    .array(
      z.object({
        url: z.string().min(1),
        publicId: z.string().optional(),
        caption: z.string().max(200).optional(),
        isSample: z.boolean().optional(),
      })
    )
    .max(5)
    .optional(),
  forceNewIssue: z.boolean().optional().default(false),
  aiSuggestedCategory: z.string().optional(),
});

export const updateIssueStatusSchema = z.object({
  status: z.enum([
    'reported',
    'under_review',
    'assigned',
    'in_progress',
    'awaiting_verification',
    'resolved',
    'closed',
    'rejected',
    'duplicate',
    'reopened',
  ]),
  note: z.string().trim().max(1000).optional(),
  reason: z.string().trim().max(500).optional(),
});

export const assignIssueSchema = z.object({
  departmentId: z.string().min(1).optional(),
  workerId: z.string().min(1).optional(),
  note: z.string().trim().max(500).optional(),
  dueAt: z.string().optional(),
});

export const overridePrioritySchema = z.object({
  score: z.coerce.number().min(0).max(100),
  reason: z.string().trim().min(8).max(500),
});

export const verifyRepairSchema = z.object({
  decision: z.enum(['approved', 'rejected', 'needs_more_evidence']),
  notes: z.string().trim().min(3).max(1000),
  repairEvidenceId: z.string().optional(),
});

export const reopenIssueSchema = z.object({
  reason: z.string().trim().min(5).max(800),
});

export const feedbackSchema = z.object({
  rating: z.coerce.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional(),
  confirmedResolved: z.boolean().default(true),
});

export const duplicateCheckSchema = z.object({
  lng: z.coerce.number().min(-180).max(180),
  lat: z.coerce.number().min(-90).max(90),
  category: z.enum(ISSUE_CATEGORIES as [string, ...string[]]),
  title: z.string().optional(),
  description: z.string().optional(),
  radiusMeters: z.coerce.number().min(10).max(500).optional(),
});

export const monsoonSimulateSchema = z.object({
  scenario: z.enum(['normal', 'light', 'heavy', 'extreme']),
  wardId: z.string().optional(),
});

export const createPreventiveTaskSchema = z.object({
  title: z.string().trim().min(4).max(160),
  description: z.string().trim().min(5).max(1000),
  wardId: z.string().optional(),
  departmentId: z.string().optional(),
  assignedWorkerId: z.string().optional(),
  category: z.enum(ISSUE_CATEGORIES as [string, ...string[]]).optional(),
  riskScore: z.coerce.number().min(0).max(100).optional(),
  relatedIssueIds: z.array(z.string()).optional(),
  lng: z.coerce.number().optional(),
  lat: z.coerce.number().optional(),
  address: z.string().optional(),
  dueAt: z.string().optional(),
  sourceType: z.enum(['predictive_engine', 'root_cause', 'monsoon_sim', 'copilot', 'manual']).default('predictive_engine'),
});

export const copilotQuerySchema = z.object({
  question: z.string().trim().min(2).max(500),
  contextIssueId: z.string().optional(),
  scenario: z.enum(['normal', 'light', 'heavy', 'extreme']).optional(),
});
