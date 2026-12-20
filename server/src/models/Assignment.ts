import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IAssignment extends Document {
  _id: Types.ObjectId;
  issueId?: Types.ObjectId;
  preventiveTaskId?: Types.ObjectId;
  departmentId: Types.ObjectId;
  workerId?: Types.ObjectId;
  assignedBy: Types.ObjectId;
  status: 'active' | 'accepted' | 'in_progress' | 'completed' | 'reassigned' | 'cancelled';
  note?: string;
  dueAt?: Date;
  startedAt?: Date;
  completedAt?: Date;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const assignmentSchema = new Schema<IAssignment>(
  {
    issueId: { type: Schema.Types.ObjectId, ref: 'Issue', index: true },
    preventiveTaskId: { type: Schema.Types.ObjectId, ref: 'PreventiveTask', index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', required: true, index: true },
    workerId: { type: Schema.Types.ObjectId, ref: 'User', index: true },
    assignedBy: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    status: {
      type: String,
      enum: ['active', 'accepted', 'in_progress', 'completed', 'reassigned', 'cancelled'],
      default: 'active',
      index: true,
    },
    note: { type: String, maxlength: 600 },
    dueAt: { type: Date },
    startedAt: { type: Date },
    completedAt: { type: Date },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Assignment = mongoose.model<IAssignment>('Assignment', assignmentSchema);
