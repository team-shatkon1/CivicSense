import mongoose, { Schema, type Document } from 'mongoose';
import {
  DEFAULT_CITY_CONFIG,
  DEFAULT_DUPLICATE_RADIUS_METERS,
  DEFAULT_HEALTH_WEIGHTS,
  DEFAULT_PRIORITY_WEIGHTS,
  DEFAULT_SLA_TARGETS_HOURS,
} from '@civicsense/shared';
import type {
  CityConfig,
  HealthScoreWeights,
  PriorityWeights,
  SlaTargetsHours,
  WeatherScenario,
} from '@civicsense/shared';

export interface ISystemSettings extends Document {
  key: string;
  cityConfig: CityConfig;
  priorityWeights: PriorityWeights;
  slaTargetsHours: SlaTargetsHours;
  healthScoreWeights: HealthScoreWeights;
  duplicateRadiusMeters: number;
  safetyOverrideEnabled: boolean;
  safetyOverrideFloor: number;
  activeWeatherScenario: WeatherScenario;
  weatherMode: 'live' | 'simulation';
  demoBannerEnabled: boolean;
  updatedAt: Date;
}

const systemSettingsSchema = new Schema<ISystemSettings>(
  {
    key: { type: String, required: true, unique: true, default: 'global' },
    cityConfig: { type: Schema.Types.Mixed, default: () => ({ ...DEFAULT_CITY_CONFIG }) },
    priorityWeights: { type: Schema.Types.Mixed, default: () => ({ ...DEFAULT_PRIORITY_WEIGHTS }) },
    slaTargetsHours: { type: Schema.Types.Mixed, default: () => ({ ...DEFAULT_SLA_TARGETS_HOURS }) },
    healthScoreWeights: { type: Schema.Types.Mixed, default: () => ({ ...DEFAULT_HEALTH_WEIGHTS }) },
    duplicateRadiusMeters: { type: Number, default: DEFAULT_DUPLICATE_RADIUS_METERS },
    safetyOverrideEnabled: { type: Boolean, default: true },
    safetyOverrideFloor: { type: Number, default: 84, min: 70, max: 98 },
    activeWeatherScenario: {
      type: String,
      enum: ['normal', 'light', 'heavy', 'extreme'],
      default: 'normal',
    },
    weatherMode: { type: String, enum: ['live', 'simulation'], default: 'simulation' },
    demoBannerEnabled: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const SystemSettings = mongoose.model<ISystemSettings>(
  'SystemSettings',
  systemSettingsSchema
);
