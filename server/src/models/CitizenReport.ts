import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { GeoPoint, IssueCategory, IssueImage } from '@civicsense/shared';

export interface ICitizenReport extends Document {
  _id: Types.ObjectId;
  issueId: Types.ObjectId; // Canonical issue linked to
  reporterId: Types.ObjectId;
  reportType: 'initial' | 'duplicate_linked' | 'additional_evidence';
  title: string;
  description: string;
  category: IssueCategory;
  location: GeoPoint;
  images: IssueImage[];
  matchScore?: number;
  distanceMeters?: number;
  isDemo: boolean;
  createdAt: Date;
}

const citizenReportSchema = new Schema<ICitizenReport>(
  {
    issueId: { type: Schema.Types.ObjectId, ref: 'Issue', required: true, index: true },
    reporterId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    reportType: {
      type: String,
      enum: ['initial', 'duplicate_linked', 'additional_evidence'],
      default: 'initial',
    },
    title: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    category: { type: String, required: true },
    location: {
      type: { type: String, enum: ['Point'], required: true, default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    images: { type: [Object], default: [] },
    matchScore: { type: Number },
    distanceMeters: { type: Number },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

citizenReportSchema.index({ location: '2dsphere' });

export const CitizenReport = mongoose.model<ICitizenReport>('CitizenReport', citizenReportSchema);
