import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface ISupport extends Document {
  _id: Types.ObjectId;
  issueId: Types.ObjectId;
  userId: Types.ObjectId;
  note?: string;
  isDemo: boolean;
  createdAt: Date;
}

const supportSchema = new Schema<ISupport>(
  {
    issueId: { type: Schema.Types.ObjectId, ref: 'Issue', required: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    note: { type: String, maxlength: 400 },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

// Guarantees each citizen can support a canonical issue at most once
supportSchema.index({ issueId: 1, userId: 1 }, { unique: true });

export const Support = mongoose.model<ISupport>('Support', supportSchema);
