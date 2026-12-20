import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface INotification extends Document {
  _id: Types.ObjectId;
  recipientId: Types.ObjectId;
  type:
    | 'issue_created'
    | 'issue_assigned'
    | 'status_updated'
    | 'critical_alert'
    | 'priority_changed'
    | 'verification_submitted'
    | 'verification_decision'
    | 'issue_reopened'
    | 'sla_warning'
    | 'preventive_task'
    | 'support_added';
  title: string;
  message: string;
  issueId?: Types.ObjectId;
  complaintId?: string;
  link?: string;
  severity: 'info' | 'warning' | 'critical' | 'success';
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
}

const notificationSchema = new Schema<INotification>(
  {
    recipientId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, required: true, index: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    issueId: { type: Schema.Types.ObjectId, ref: 'Issue' },
    complaintId: { type: String },
    link: { type: String },
    severity: { type: String, enum: ['info', 'warning', 'critical', 'success'], default: 'info' },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date },
  },
  { timestamps: true }
);

notificationSchema.index({ recipientId: 1, isRead: 1, createdAt: -1 });

export const Notification = mongoose.model<INotification>('Notification', notificationSchema);
