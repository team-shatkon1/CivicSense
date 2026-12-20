import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IFeedback extends Document {
  _id: Types.ObjectId;
  issueId: Types.ObjectId;
  userId: Types.ObjectId;
  rating: number; // 1..5
  comment?: string;
  confirmedResolved: boolean;
  isDemo: boolean;
  createdAt: Date;
}

const feedbackSchema = new Schema<IFeedback>(
  {
    issueId: { type: Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, maxlength: 1000 },
    confirmedResolved: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

feedbackSchema.index({ issueId: 1, userId: 1 }, { unique: true });

export const Feedback = mongoose.model<IFeedback>('Feedback', feedbackSchema);
