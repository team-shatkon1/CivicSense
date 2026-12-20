import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { UserRole } from '@civicsense/shared';

export interface IUser extends Document {
  _id: Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  phone?: string;
  locality?: string;
  wardId?: Types.ObjectId;
  departmentId?: Types.ObjectId;
  avatarUrl?: string;
  preferredLanguage: 'en' | 'hi' | 'mr';
  isDemo: boolean;
  demoSlot?: UserRole;
  isActive: boolean;
  lastLoginAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<IUser>(
  {
    name: { type: String, required: true, trim: true, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true, index: true },
    passwordHash: { type: String, required: true, select: false },
    role: {
      type: String,
      enum: ['citizen', 'officer', 'worker', 'admin'],
      default: 'citizen',
      index: true,
    },
    phone: { type: String, trim: true, maxlength: 20 },
    locality: { type: String, trim: true, maxlength: 100 },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward', index: true },
    departmentId: { type: Schema.Types.ObjectId, ref: 'Department', index: true },
    avatarUrl: { type: String },
    preferredLanguage: { type: String, enum: ['en', 'hi', 'mr'], default: 'en' },
    isDemo: { type: Boolean, default: false, index: true },
    demoSlot: { type: String, enum: ['citizen', 'officer', 'worker', 'admin'] },
    isActive: { type: Boolean, default: true },
    lastLoginAt: { type: Date },
  },
  { timestamps: true }
);

userSchema.index({ role: 1, departmentId: 1 });

export const User = mongoose.model<IUser>('User', userSchema);
