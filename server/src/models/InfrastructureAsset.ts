import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { AssetType, GeoLineString, GeoPoint } from '@civicsense/shared';

export interface IInfrastructureAsset extends Document {
  _id: Types.ObjectId;
  name: string;
  type: AssetType;
  location?: GeoPoint;
  corridorLine?: GeoLineString;
  wardId?: Types.ObjectId;
  description?: string;
  metadata?: {
    capacityLabel?: string;
    emergencyBufferMeters?: number;
    monsoonRiskNote?: string;
    simulatedRoute?: boolean;
    alternativeRouteNote?: string;
  };
  isDemo: boolean;
  createdAt: Date;
}

const infrastructureAssetSchema = new Schema<IInfrastructureAsset>(
  {
    name: { type: String, required: true, trim: true },
    type: {
      type: String,
      enum: [
        'hospital',
        'school',
        'fire_station',
        'emergency_corridor',
        'drainage_trunk',
        'monsoon_zone',
        'substation',
      ],
      required: true,
      index: true,
    },
    location: {
      type: { type: String, enum: ['Point'] },
      coordinates: { type: [Number] },
    },
    corridorLine: {
      type: { type: String, enum: ['LineString'] },
      coordinates: { type: [[Number]] },
    },
    wardId: { type: Schema.Types.ObjectId, ref: 'Ward', index: true },
    description: { type: String },
    metadata: { type: Schema.Types.Mixed },
    isDemo: { type: Boolean, default: true },
  },
  { timestamps: true }
);

infrastructureAssetSchema.index({ location: '2dsphere' }, { sparse: true });
infrastructureAssetSchema.index({ corridorLine: '2dsphere' }, { sparse: true });

export const InfrastructureAsset = mongoose.model<IInfrastructureAsset>(
  'InfrastructureAsset',
  infrastructureAssetSchema
);
