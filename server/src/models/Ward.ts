import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { GeoPoint, GeoPolygon } from '@civicsense/shared';

export interface IWard extends Document {
  _id: Types.ObjectId;
  code: string;
  name: string;
  zone: string;
  center: GeoPoint;
  boundary: GeoPolygon;
  populationEstimate: number | null;
  populationSource: string;
  areaSqKm: number;
  drainageVulnerability: number; // 0..100
  monsoonRiskLevel: 'low' | 'moderate' | 'high' | 'severe';
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const wardSchema = new Schema<IWard>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true, index: true },
    zone: { type: String, required: true, trim: true },
    center: {
      type: { type: String, enum: ['Point'], required: true, default: 'Point' },
      coordinates: { type: [Number], required: true },
    },
    boundary: {
      type: { type: String, enum: ['Polygon'], required: true, default: 'Polygon' },
      coordinates: { type: [[[Number]]], required: true },
    },
    populationEstimate: { type: Number, default: null },
    populationSource: {
      type: String,
      default: 'Approximate demonstration estimate (not official census figure)',
    },
    areaSqKm: { type: Number, default: 6.5 },
    drainageVulnerability: { type: Number, default: 45, min: 0, max: 100 },
    monsoonRiskLevel: {
      type: String,
      enum: ['low', 'moderate', 'high', 'severe'],
      default: 'moderate',
    },
    isDemo: { type: Boolean, default: true },
  },
  { timestamps: true }
);

wardSchema.index({ center: '2dsphere' });
wardSchema.index({ boundary: '2dsphere' });

export const Ward = mongoose.model<IWard>('Ward', wardSchema);
