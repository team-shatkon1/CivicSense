import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type {
  DataSourceType,
  GeoPoint,
  IssueCategory,
  IssueImage,
  IssueStatus,
  PriorityBreakdown,
  PriorityLevel,
  VerificationStatus,
} from '@civicsense/shared';

export interface IIssue extends Document {
  _id: Types.ObjectId;
  complaintId: string;
  trackingToken: string;
  idempotencyKey?: string;
  title: string;
  description: string;
  category: IssueCategory;
  location: GeoPoint;
  publicLocation: GeoPoint; // Slightly generalized for public privacy
  address: string;
  landmark?: string;
  wardId?: Types.ObjectId;
  wardName?: string;
  images: IssueImage[];
  severity: number; // 1..5
  priorityScore: number; // 0..100
  priorityLevel: PriorityLevel;
  priorityBreakdown: PriorityBreakdown;
  electricalHazardFlag: boolean;
  uniqueSupportCount: number;
  status: IssueStatus;
  canonicalIssueId?: Types.ObjectId; // When merged as duplicate
  departmentId?: Types.ObjectId;
  assignedWorkerId?: Types.ObjectId;
  createdBy: Types.ObjectId;
  isAnonymousPublic: boolean;
  assignedAt?: Date;
  inProgressAt?: Date;
  resolvedAt?: Date;
  closedAt?: Date;
  reopenedCount: number;
  slaDeadline?: Date;
  slaHours?: number;
  slaBreached: boolean;
  escalationLevel: number;
  recurrenceInformation: {
    nearbyCount90d: number;
    isRecurring: boolean;
    lastSimilarDate?: Date;
    relatedIssueIds: Types.ObjectId[];
    clusterKey?: string;
  };
  nearestEssentialService?: {
    assetId?: Types.ObjectId;
    name: string;
    type: string;
    distanceMeters: number;
  };
  emergencyCorridorImpact?: {
    corridorName: string;
    distanceMeters: number;
    isAffected: boolean;
  };
  estimatedPopulationAffected?: number | null;
  verificationStatus: VerificationStatus;
  aiMetadata?: {
    suggestedCategory?: string;
    provider?: string;
    requiresHumanReview?: boolean;
    uncertainty?: string;
  };
  storyTag?: string; // Identifies cohesive demo stories (e.g. 'katraj_hospital_drain', 'jm_road_manhole')
  dataSource: DataSourceType;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const issueImageSchema = new Schema<IssueImage>(
  {
    url: { type: String, required: true },
    publicId: { type: String },
    caption: { type: String },
    uploadedAt: { type: String, required: true },
    isSample: { type: Boolean, default: false },
    metadataStripped: { type: Boolean, default: true },
  },
  { _id: false }
);

const issueSchema = new Schema<IIssue>(
  {
    complaintId: { type: String, required: true, unique: true, index: true },
    trackingToken: { type: String, required: true, unique: true, index: true },
    idempotencyKey: { type: String, sparse: true, unique: true },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    description: { type: String, required: true, trim: true, maxlength: 2000 },
    category: {
      type: String,
      enum: [
        'pothole',
        'road_damage',
        'garbage_overflow',
        'water_leakage',
        'drainage_blockage',
        'waterlogging',
        'broken_streetlight',
        'damaged_footpath',
        'fallen_tree',
        'open_manhole',
        'other',
      ],
      required: true,
      index: true,
    },
    location: {
      type: { type: String, enum: ['Point'], required: true, default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    publicLocation: {
      type: { type: String, enum: ['Point'], required: true, default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    address: { type: String, required: true, trim: true },
    landmark: { type: String, trim: true },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward', index: true },
    wardName: { type: String },
    images: { type: [issueImageSchema], default: [] },
    severity: { type: Number, required: true, min: 1, max: 5, default: 3 },
    priorityScore: { type: Number, required: true, min: 0, max: 100, default: 50, index: true },
    priorityLevel: {
      type: String,
      enum: ['critical', 'high', 'medium', 'low'],
      required: true,
      default: 'medium',
      index: true,
    },
    priorityBreakdown: { type: Schema.Types.Mixed, required: true },
    electricalHazardFlag: { type: Boolean, default: false },
    uniqueSupportCount: { type: Number, required: true, default: 1, min: 1 },
    status: {
      type: String,
      enum: [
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
      ],
      default: 'reported',
      index: true,
    },
    canonicalIssueId: { type: Schema.Types.ObjectId, ref: 'Issue', index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', index: true },
    assignedWorkerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    isAnonymousPublic: { type: Boolean, default: true },
    assignedAt: { type: Date },
    inProgressAt: { type: Date },
    resolvedAt: { type: Date },
    closedAt: { type: Date },
    reopenedCount: { type: Number, default: 0 },
    slaDeadline: { type: Date, index: true },
    slaHours: { type: Number },
    slaBreached: { type: Boolean, default: false, index: true },
    escalationLevel: { type: Number, default: 0 },
    recurrenceInformation: {
      nearbyCount90d: { type: Number, default: 0 },
      isRecurring: { type: Boolean, default: false, index: true },
      lastSimilarDate: { type: Date },
      relatedIssueIds: { type: [Schema.Types.ObjectId], ref: 'Issue', default: [] },
      clusterKey: { type: String },
    },
    nearestEssentialService: {
      assetId: { type: Schema.Types.ObjectId, ref: 'InfrastructureAsset' },
      name: { type: String },
      type: { type: String },
      distanceMeters: { type: Number },
    },
    emergencyCorridorImpact: {
      corridorName: { type: String },
      distanceMeters: { type: Number },
      isAffected: { type: Boolean, default: false },
    },
    estimatedPopulationAffected: { type: Number, default: null },
    verificationStatus: {
      type: String,
      enum: ['pending', 'submitted', 'approved', 'rejected', 'needs_more_evidence'],
      default: 'pending',
      index: true,
    },
    aiMetadata: {
      suggestedCategory: { type: String },
      provider: { type: String },
      requiresHumanReview: { type: Boolean },
      uncertainty: { type: String },
    },
    storyTag: { type: String, index: true },
    dataSource: {
      type: String,
      enum: [
        'citizen_report',
        'officer_created',
        'preventive_engine',
        'demo_seed',
        'ai_assisted',
        'rule_based_fallback',
      ],
      default: 'citizen_report',
    },
    isDemo: { type: Boolean, default: false, index: true },
  },
  { timestamps: true }
);

issueSchema.index({ location: '2dsphere' });
issueSchema.index({ publicLocation: '2dsphere' });
issueSchema.index({ status: 1, priorityScore: -1 });
issueSchema.index({ wardId: 1, category: 1, createdAt: -1 });
issueSchema.index({ departmentId: 1, status: 1 });
issueSchema.index({ createdAt: -1 });
issueSchema.index({ title: 'text', description: 'text', address: 'text', complaintId: 'text' });

export const Issue = mongoose.model<IIssue>('Issue', issueSchema);
