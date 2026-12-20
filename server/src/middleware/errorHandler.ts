import type { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import multer from 'multer';
import { AppError } from '../utils/errors.js';
import { sendError } from '../utils/response.js';
import { env } from '../config/env.js';

export function notFoundHandler(req: Request, res: Response): void {
  sendError(res, 404, 'ROUTE_NOT_FOUND', `No endpoint matched ${req.method} ${req.originalUrl}`);
}

export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction): void {
  if (err instanceof AppError) {
    sendError(res, err.statusCode, err.code, err.message, err.details);
    return;
  }

  if (err instanceof multer.MulterError) {
    sendError(res, 400, 'UPLOAD_ERROR', err.message);
    return;
  }

  if (err instanceof mongoose.Error.CastError) {
    sendError(res, 400, 'INVALID_ID', `Invalid identifier for field "${err.path}".`);
    return;
  }

  if (err instanceof mongoose.Error.ValidationError) {
    sendError(res, 400, 'DB_VALIDATION_ERROR', err.message);
    return;
  }

  if (typeof err === 'object' && err !== null && 'code' in err && (err as { code: number }).code === 11000) {
    sendError(res, 409, 'DUPLICATE_KEY', 'A record with this unique value already exists.');
    return;
  }

  const message =
    err instanceof Error && !env.isProd ? err.message : 'An unexpected server error occurred.';
  if (!env.isProd) {
    console.error('[error]', err);
  }
  sendError(res, 500, 'INTERNAL_ERROR', message);
}
