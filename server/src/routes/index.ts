import { Router } from 'express';
import { getConnectedDbInfo } from '../config/db.js';
import { env } from '../config/env.js';
import { authRouter } from './authRoutes.js';
import { uploadRouter } from './uploadRoutes.js';
import { issueRouter } from './issueRoutes.js';
import { metaRouter } from './metaRoutes.js';
import { intelligenceRouter } from './intelligenceRoutes.js';
import { adminRouter } from './adminRoutes.js';
import { sendSuccess } from '../utils/response.js';

export const apiRouter = Router();

// Ultra-lightweight keep-alive ping endpoint (no DB hit) for Render / UptimeRobot / cron-job.org
apiRouter.get('/ping', (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({ ok: true, service: 'civicsense-api', ts: Date.now() });
});

apiRouter.get('/health', (_req, res) => {
  const db = getConnectedDbInfo();
  sendSuccess(res, {
    status: 'ok',
    service: 'civicsense-api',
    timestamp: new Date().toISOString(),
    database: db,
    features: {
      geminiConfigured: Boolean(env.geminiApiKey),
      weatherProvider: env.weatherProvider,
      geocodingProvider: env.geocodingProvider,
      storageProvider: env.storageProvider,
      demoMode: env.demoMode,
    },
  });
});

apiRouter.use('/auth', authRouter);
apiRouter.use('/uploads', uploadRouter);
apiRouter.use('/issues', issueRouter);
apiRouter.use('/', metaRouter);
apiRouter.use('/', intelligenceRouter);
apiRouter.use('/admin', adminRouter);
