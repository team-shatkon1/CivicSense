import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { IssueStatus } from '@civicsense/shared';

export interface IComplaintActivity extends Document {
  _id: Types.ObjectId;
  issueId: Types.ObjectId;
  actorId?: Types.ObjectId;
  actorName: string;
  actorRole: string;
  action: string;
  previousStatus?: IssueStatus;
  newStatus?: IssueStatus;
  note?: string;
  reason?: string;
  evidenceUrls?: string[];
  isPublicVisible: boolean;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const complaintActivitySchema = new Schema<IComplaintActivity>(
  {
    issueId: { type: Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    actorName: { type: String, required: true },
    actorRole: { type: String, required: true },
    action: { type: String, required: true },
    previousStatus: { type: String },
    newStatus: { type: String },
    note: { type: String },
    reason: { type: String },
    evidenceUrls: { type: [String], default: [] },
    isPublicVisible: { type: Boolean, default: true },
    metadata: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

complaintActivitySchema.index({ issueId: 1, createdAt: 1 });

export const ComplaintActivity = mongoose.model<IComplaintActivity>(
  'ComplaintActivity',
  complaintActivitySchema
);
