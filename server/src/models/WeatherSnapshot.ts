import mongoose, { Schema, type Document, type Types } from 'mongoose';
import type { WeatherScenario } from '@civicsense/shared';

export interface IWeatherSnapshot extends Document {
  _id: Types.ObjectId;
  cityName: string;
  scenario: WeatherScenario;
  source: 'open-meteo' | 'openweather' | 'demo_simulation';
  temperatureC: number;
  humidityPct: number;
  rainfallMmPerHr: number;
  windKmh: number;
  conditionLabel: string;
  advisory?: string;
  recordedAt: Date;
  isSimulation: boolean;
}

const weatherSnapshotSchema = new Schema<IWeatherSnapshot>(
  {
    cityName: { type: String, required: true, default: 'Pune' },
    scenario: { type: String, enum: ['normal', 'light', 'heavy', 'extreme'], required: true },
    source: {
      type: String,
      enum: ['open-meteo', 'openweather', 'demo_simulation'],
      default: 'demo_simulation',
    },
    temperatureC: { type: Number, required: true },
    humidityPct: { type: Number, required: true },
    rainfallMmPerHr: { type: Number, required: true },
    windKmh: { type: Number, required: true },
    conditionLabel: { type: String, required: true },
    advisory: { type: String },
    recordedAt: { type: Date, default: Date.now, index: true },
    isSimulation: { type: Boolean, default: true },
  },
  { timestamps: true }
);

export const WeatherSnapshot = mongoose.model<IWeatherSnapshot>(
  'WeatherSnapshot',
  weatherSnapshotSchema
);
