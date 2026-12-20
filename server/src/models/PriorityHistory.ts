import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { PriorityBreakdown, PriorityLevel } from '@civicsense/shared';

export interface IPriorityHistory extends Document {
  _id: Types.ObjectId;
  issueId: Types.ObjectId;
  previousScore: number;
  newScore: number;
  previousLevel: PriorityLevel;
  newLevel: PriorityLevel;
  reason: string;
  triggerType:
    | 'initial'
    | 'support_added'
    | 'severity_updated'
    | 'weather_change'
    | 'recurrence_update'
    | 'manual_override'
    | 'context_update';
  actorId?: Types.ObjectId;
  breakdownSnapshot?: PriorityBreakdown;
  createdAt: Date;
}

const priorityHistorySchema = new Schema<IPriorityHistory>(
  {
    issueId: { type: Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
    previousScore: { type: Number, required: true },
    newScore: { type: Number, required: true },
    previousLevel: { type: String, enum: ['critical', 'high', 'medium', 'low'], required: true },
    newLevel: { type: String, enum: ['critical', 'high', 'medium', 'low'], required: true },
    reason: { type: String, required: true },
    triggerType: { type: String, required: true },
    actorId: { type: Schema.Types.ObjectId, ref: 'User' },
    breakdownSnapshot: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);

priorityHistorySchema.index({ issueId: 1, createdAt: 1 });

export const PriorityHistory = mongoose.model<IPriorityHistory>(
  'PriorityHistory',
  priorityHistorySchema
);
