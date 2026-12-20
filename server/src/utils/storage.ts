import fs from 'node:fs/promises';
import path from 'node:path';
import crypto from 'node:crypto';
import { v2 as cloudinary } from 'cloudinary';
import { env } from '../config/env.js';

if (env.storageProvider === 'cloudinary' && env.cloudinary.cloudName) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

export interface StoredImageResult {
  url: string;
  publicId: string;
  provider: 'local' | 'cloudinary';
}

export async function saveImageBuffer(
  buffer: Buffer,
  ext: string,
  mime: string,
  folder = 'issues'
): Promise<StoredImageResult> {
  if (
    env.storageProvider === 'cloudinary' &&
    env.cloudinary.cloudName &&
    env.cloudinary.apiKey &&
    env.cloudinary.apiSecret
  ) {
    const uploaded = await new Promise<{ secure_url: string; public_id: string }>((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          folder: `civicsense/${folder}`,
          resource_type: 'image',
        },
        (err, result) => {
          if (err || !result) reject(err ?? new Error('Cloudinary upload failed'));
          else resolve(result);
        }
      );
      stream.end(buffer);
    });
    return {
      url: uploaded.secure_url,
      publicId: uploaded.public_id,
      provider: 'cloudinary',
    };
  }

  // Safe local disk storage under server/uploads/<folder>/
  const safeFolder = folder.replace(/[^a-z0-9_-]/gi, '');
  const targetDir = path.join(env.uploadDir, safeFolder);
  await fs.mkdir(targetDir, { recursive: true });
  const filename = `${Date.now()}-${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const fullPath = path.join(targetDir, filename);
  await fs.writeFile(fullPath, buffer);
  return {
    url: `/uploads/${safeFolder}/${filename}`,
    publicId: `local:${safeFolder}/${filename}`,
    provider: 'local',
  };
}

export async function loadImageBytesForAi(url: string): Promise<{ buffer: Buffer; mimeType: string } | null> {
  try {
    if (url.startsWith('/uploads/')) {
      const rel = url.replace(/^\/uploads\//, '');
      const fullPath = path.join(env.uploadDir, rel);
      const resolved = path.resolve(fullPath);
      if (!resolved.startsWith(path.resolve(env.uploadDir))) return null;
      const buf = await fs.readFile(resolved);
      const mimeType = url.endsWith('.png') ? 'image/png' : url.endsWith('.webp') ? 'image/webp' : 'image/jpeg';
      return { buffer: buf, mimeType };
    }
    if (url.startsWith('/samples/')) {
      const rel = path.basename(url);
      const fullPath = path.join(env.uploadDir, 'samples', rel);
      const buf = await fs.readFile(fullPath);
      return { buffer: buf, mimeType: 'image/jpeg' };
    }
    return null;
  } catch {
    return null;
  }
}
