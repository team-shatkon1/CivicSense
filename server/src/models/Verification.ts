import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { RepairVerificationAiResult } from '@civicsense/shared';

export interface IVerification extends Document {
  _id: Types.ObjectId;
  issueId: Types.ObjectId;
  repairEvidenceId: Types.ObjectId;
  reviewerId: Types.ObjectId;
  decision: 'approved' | 'rejected' | 'needs_more_evidence';
  notes: string;
  aiAssessmentSnapshot?: RepairVerificationAiResult;
  createdAt: Date;
}

const verificationSchema = new Schema<IVerification>(
  {
    issueId: { type: Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
    repairEvidenceId: { type: Schema.Types.ObjectId, ref: 'RepairEvidence', required: true },
    reviewerId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    decision: {
      type: String,
      enum: ['approved', 'rejected', 'needs_more_evidence'],
      required: true,
    },
    notes: { type: String, required: true, maxlength: 1000 },
    aiAssessmentSnapshot: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

export const Verification = mongoose.model<IVerification>('Verification', verificationSchema);
