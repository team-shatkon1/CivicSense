import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { GeoPoint, IssueImage, RepairVerificationAiResult } from '@civicsense/shared';

export interface IRepairEvidence extends Document {
  _id: Types.ObjectId;
  issueId: Types.ObjectId;
  workerId: Types.ObjectId;
  beforeImageUrl?: string;
  afterImages: IssueImage[];
  workNotes: string;
  materialsUsed?: string;
  capturedLocation?: GeoPoint;
  aiAssessment?: RepairVerificationAiResult;
  status: 'submitted' | 'approved' | 'rejected' | 'needs_more_evidence';
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const repairEvidenceSchema = new Schema<IRepairEvidence>(
  {
    issueId: { type: Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
    workerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    beforeImageUrl: { type: String },
    afterImages: { type: [Object], default: [] },
    workNotes: { type: String, required: true, maxlength: 2000 },
    materialsUsed: { type: String, maxlength: 500 },
    capturedLocation: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number] },
    },
    aiAssessment: { type: Schema.Types.Mixed },
    status: {
      type: String,
      enum: ['submitted', 'approved', 'rejected', 'needs_more_evidence'],
      default: 'submitted',
      index: true,
    },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const RepairEvidence = mongoose.model<IRepairEvidence>('RepairEvidence', repairEvidenceSchema);
