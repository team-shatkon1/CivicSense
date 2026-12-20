import mongoose, { Schema, type Document, type Types } from 'mongoose';

export interface IDepartment extends Document {
  _id: Types.ObjectId;
  code: string;
  name: string;
  shortName: string;
  description: string;
  contactEmail: string;
  color: string;
  headOfficerId?: Types.ObjectId;
  slaTargetMultiplier: number;
  isActive: boolean;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const departmentSchema = new Schema<IDepartment>(
  {
    code: { type: String, required: true, unique: true, uppercase: true, trim: true },
    name: { type: String, required: true, trim: true },
    shortName: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    contactEmail: { type: String, default: '' },
    color: { type: String, default: '#0F766E' },
    headOfficerId: { type: Schema.Types.ObjectId, ref: 'User' },
    slaTargetMultiplier: { type: Number, default: 1.0, min: 0.25, max: 3 },
    isActive: { type: Boolean, default: true },
    isDemo: { type: Boolean, default: false },
  },
  { timestamps: true }
);

export const Department = mongoose.model<IDepartment>('Department', departmentSchema);
