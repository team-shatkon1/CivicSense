import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { GeoPoint, IssueCategory, PriorityLevel } from '@civicsense/shared';

export interface IRiskAssessment extends Document {
  _id: Types.ObjectId;
  locality: string;
  wardId?: Types.ObjectId;
  wardName?: string;
  infrastructureType: IssueCategory | 'drainage' | 'road_surface' | 'lighting';
  location: GeoPoint;
  riskIndex: number; // 0..100 (explainable heuristic, NOT statistical probability)
  riskLevel: PriorityLevel;
  factors: Array<{
    name: string;
    score: number;
    maxScore: number;
    detail: string;
  }>;
  supportingIssueIds: Types.ObjectId[];
  suggestedInspection: string;
  recommendedAction: string;
  dataSource: string;
  scenario: 'normal' | 'light' | 'heavy' | 'extreme';
  lastCalculatedAt: Date;
  isDemo: boolean;
}

const riskAssessmentSchema = new Schema<IRiskAssessment>(
  {
    locality: { type: String, required: true },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward', index: true },
    wardName: { type: String },
    infrastructureType: { type: String, required: true },
    location: {
      type: { type: String, enum: ['Point'], required: true, default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    riskIndex: { type: Number, required: true, min: 0, max: 100 },
    riskLevel: { type: String, enum: ['critical', 'high', 'medium', 'low'], required: true },
    factors: { type: [Object], default: [] },
    supportingIssueIds: { type: [Schema.Types.ObjectId], ref: 'Issue', default: [] },
    suggestedInspection: { type: String, required: true },
    recommendedAction: { type: String, required: true },
    dataSource: { type: String, default: 'rule_based_engine_v1' },
    scenario: { type: String, enum: ['normal', 'light', 'heavy', 'extreme'], default: 'normal' },
    lastCalculatedAt: { type: Date, default: Date.now },
    isDemo: { type: Boolean, default: true },
  },
  { timestamps: true }
);

riskAssessmentSchema.index({ location: '2dsphere' });
riskAssessmentSchema.index({ scenario: 1, riskIndex: -1 });

export const RiskAssessment = mongoose.model<IRiskAssessment>('RiskAssessment', riskAssessmentSchema);
