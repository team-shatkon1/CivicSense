import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { GeoPoint, IssueCategory } from '@civicsense/shared';

export interface IPreventiveTask extends Document {
  _id: Types.ObjectId;
  taskCode: string;
  title: string;
  description: string;
  category?: IssueCategory;
  wardId?: Types.ObjectId;
  departmentId?: Types.ObjectId;
  assignedWorkerId?: Types.ObjectId;
  createdBy: Types.ObjectId;
  location?: GeoPoint;
  address?: string;
  riskScore?: number;
  relatedIssueIds: Types.ObjectId[];
  sourceType: 'predictive_engine' | 'root_cause' | 'monsoon_sim' | 'copilot' | 'manual';
  status: 'scheduled' | 'assigned' | 'in_progress' | 'completed' | 'cancelled';
  dueAt?: Date;
  completedAt?: Date;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const preventiveTaskSchema = new Schema<IPreventiveTask>(
  {
    taskCode: { type: String, required: true, unique: true },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true },
    category: { type: String },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward', index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', index: true },
    assignedWorkerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    location: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number] },
    },
    address: { type: String },
    riskScore: { type: Number, min: 0, max: 100 },
    relatedIssueIds: { type: [Schema.Types.ObjectId], ref: 'Issue', default: [] },
    sourceType: {
      type: String,
      enum: ['predictive_engine', 'root_cause', 'monsoon_sim', 'copilot', 'manual'],
      default: 'predictive_engine',
    },
    status: {
      type: String,
      enum: ['scheduled', 'assigned', 'in_progress', 'completed', 'cancelled'],
      default: 'scheduled',
      index: true,
    },
    dueAt: { type: Date },
    completedAt: { type: Date },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

preventiveTaskSchema.index({ location: '2dsphere' }, { sparse: true });

export const PreventiveTask = mongoose.model<IPreventiveTask>(
  'PreventiveTask',
  preventiveTaskSchema
);
