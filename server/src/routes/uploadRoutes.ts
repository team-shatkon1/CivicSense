import { Router } from 'express';
import multer from 'multer';
import { env } from '../config/env.js';
import { requireAuth } from '../middleware/auth.js';
import { sanitizeImageBuffer } from '../utils/imageSecurity.js';
import { loadImageBytesForAi, saveImageBuffer } from '../utils/storage.js';
import { analyzeIssueImage } from '../services/ai/aiService.js';
import { ValidationError } from '../utils/errors.js';
import { sendSuccess } from '../utils/response.js';

export const uploadRouter = Router();

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: env.maxUploadMb * 1024 * 1024, files: 5 },
  fileFilter: (_req, file, cb) => {
    const allowed = ['image/jpeg', 'image/png', 'image/webp'];
    if (allowed.includes(file.mimetype)) cb(null, true);
    else cb(new ValidationError('Only JPEG, PNG, and WebP images are accepted.'));
  },
});

uploadRouter.post('/images', requireAuth, upload.array('images', 5), async (req, res, next) => {
  try {
    const files = (req.files as Express.Multer.File[]) ?? [];
    if (files.length === 0) throw new ValidationError('At least one image file is required.');

    const folder = req.body.folder === 'repairs' ? 'repairs' : 'issues';
    const results = [];

    for (const file of files) {
      const checked = sanitizeImageBuffer(file.buffer);
      if (!checked.ok) {
        throw new ValidationError(checked.error);
      }
      const saved = await saveImageBuffer(checked.cleanBuffer, checked.ext, checked.mime, folder);
      results.push({
        url: saved.url,
        publicId: saved.publicId,
        provider: saved.provider,
        metadataStripped: checked.metadataStripped,
        uploadedAt: new Date().toISOString(),
        originalName: file.originalname.replace(/[^a-zA-Z0-9._-]/g, '_'),
      });
    }

    sendSuccess(res, { images: results }, 201);
  } catch (err) {
    next(err);
  }
});

// Multimodal AI image analysis (Gemini or honest rule-based fallback)
uploadRouter.post('/analyze-image', requireAuth, upload.single('image'), async (req, res, next) => {
  try {
    const hintText = typeof req.body.hint === 'string' ? req.body.hint : '';
    const sampleUrl = typeof req.body.sampleUrl === 'string' ? req.body.sampleUrl : '';

    if (req.file) {
      const checked = sanitizeImageBuffer(req.file.buffer);
      if (!checked.ok) throw new ValidationError(checked.error);
      const analysis = await analyzeIssueImage({
        imageBuffer: checked.cleanBuffer,
        mimeType: checked.mime,
        hintText,
        filename: req.file.originalname,
      });
      return sendSuccess(res, analysis);
    }

    if (sampleUrl && (sampleUrl.startsWith('/samples/') || sampleUrl.startsWith('/uploads/'))) {
      const loaded = await loadImageBytesForAi(sampleUrl);
      const analysis = await analyzeIssueImage({
        imageBuffer: loaded?.buffer,
        mimeType: loaded?.mimeType,
        hintText,
        filename: sampleUrl,
      });
      return sendSuccess(res, analysis);
    }

    const analysis = await analyzeIssueImage({ hintText });
    sendSuccess(res, analysis);
  } catch (err) {
    next(err);
  }
});
