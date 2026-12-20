import dotenv from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const nodeEnv = process.env.NODE_ENV ?? 'development';
const isProd = nodeEnv === 'production';
const renderExternalUrl = (process.env.RENDER_EXTERNAL_URL ?? '').trim().replace(/\/+$/, '');
const configuredCorsOrigins = (
  process.env.CORS_ORIGINS ?? 'http://localhost:5173,http://127.0.0.1:5173'
)
  .split(',')
  .map((s) => s.trim().replace(/\/+$/, ''))
  .filter(Boolean);
const corsOrigins = Array.from(
  new Set(renderExternalUrl ? [...configuredCorsOrigins, renderExternalUrl] : configuredCorsOrigins)
);

export const env = {
  nodeEnv,
  isProd,
  port: Number(process.env.PORT ?? 5000),
  serveClient:
    process.env.SERVE_CLIENT === 'true' ||
    (isProd && process.env.SERVE_CLIENT !== 'false'),
  clientUrl: (process.env.CLIENT_URL ?? (renderExternalUrl || 'http://localhost:5173')).replace(/\/+$/, ''),
  corsOrigins,
  mongodbUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/civicsense',
  useInMemoryMongo:
    process.env.USE_IN_MEMORY_MONGO === 'true' ||
    (!isProd && process.env.USE_IN_MEMORY_MONGO !== 'false'),
  jwtSecret:
    process.env.JWT_SECRET ??
    (isProd ? '' : 'civicsense-dev-jwt-secret-change-in-production-2026'),
  csrfSecret:
    process.env.CSRF_SECRET ??
    (isProd ? '' : 'civicsense-dev-csrf-secret-change-in-production-2026'),
  cookieSecure: process.env.COOKIE_SECURE === 'true' || (isProd && process.env.COOKIE_SECURE !== 'false'),
  cookieSameSite: (process.env.COOKIE_SAME_SITE as 'lax' | 'strict' | 'none') ?? 'lax',
  demoMode:
    (!isProd && process.env.DEMO_MODE !== 'false') ||
    (isProd && process.env.ALLOW_DEMO_LOGIN === 'true'),
  geminiApiKey: process.env.GEMINI_API_KEY ?? '',
  geminiModel: process.env.GEMINI_MODEL ?? 'gemini-2.0-flash',
  storageProvider: (process.env.STORAGE_PROVIDER ?? 'local') as 'local' | 'cloudinary',
  uploadDir: process.env.UPLOAD_DIR ?? path.resolve(__dirname, '../../uploads'),
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 8),
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME ?? '',
    apiKey: process.env.CLOUDINARY_API_KEY ?? '',
    apiSecret: process.env.CLOUDINARY_API_SECRET ?? '',
  },
  weatherProvider: (process.env.WEATHER_PROVIDER ?? 'demo') as 'open-meteo' | 'openweather' | 'demo',
  openWeatherApiKey: process.env.OPENWEATHER_API_KEY ?? '',
  geocodingProvider: (process.env.GEOCODING_PROVIDER ?? 'demo') as 'nominatim' | 'demo',
  geocodingUserAgent: process.env.GEOCODING_USER_AGENT ?? 'CivicSenseDemo/1.0',
  smtp: {
    host: process.env.SMTP_HOST ?? '',
    port: Number(process.env.SMTP_PORT ?? 587),
    user: process.env.SMTP_USER ?? '',
    pass: process.env.SMTP_PASS ?? '',
    from: process.env.SMTP_FROM ?? 'noreply@civicsense.local',
  },
  city: {
    cityName: process.env.CITY_NAME ?? 'Pune',
    state: process.env.CITY_STATE ?? 'Maharashtra',
    country: process.env.CITY_COUNTRY ?? 'India',
    center: {
      lat: Number(process.env.CITY_CENTER_LAT ?? 18.5204),
      lng: Number(process.env.CITY_CENTER_LNG ?? 73.8567),
    },
    defaultZoom: Number(process.env.CITY_DEFAULT_ZOOM ?? 12),
  },
  keepAlive: {
    enabled:
      process.env.KEEP_ALIVE_ENABLED === 'true' ||
      (isProd && Boolean(process.env.RENDER_EXTERNAL_URL) && process.env.KEEP_ALIVE_ENABLED !== 'false'),
    url: (process.env.KEEP_ALIVE_URL ?? process.env.RENDER_EXTERNAL_URL ?? '').replace(/\/+$/, ''),
    intervalMin: Math.min(14, Math.max(1, Number(process.env.KEEP_ALIVE_INTERVAL_MIN ?? 12))),
  },
};

if (env.isProd && (!env.jwtSecret || env.jwtSecret.length < 24)) {
  throw new Error('JWT_SECRET must be set (>= 24 characters) in production.');
}
