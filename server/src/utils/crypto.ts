import crypto from 'node:crypto';
import { env } from '../config/env.js';

export function generateComplaintId(year = new Date().getFullYear()): string {
  const rand = crypto.randomInt(100000, 999999);
  return `CS-PNQ-${year}-${rand}`;
}

export function generateTrackingToken(): string {
  return crypto.randomBytes(12).toString('base64url');
}

export function generateTaskCode(): string {
  const rand = crypto.randomInt(10000, 99999);
  return `PRV-${new Date().getFullYear()}-${rand}`;
}

export function createCsrfToken(sessionId: string): string {
  return crypto
    .createHmac('sha256', env.csrfSecret || 'dev-csrf')
    .update(sessionId)
    .digest('hex')
    .slice(0, 32);
}

export function safeCompare(a: string, b: string): boolean {
  const ba = Buffer.from(a);
  const bb = Buffer.from(b);
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function escapeCsvCell(val: unknown): string {
  const s = val == null ? '' : String(val);
  // Prevent CSV formula injection
  const neutralized = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  if (/[",\n\r]/.test(neutralized)) {
    return `"${neutralized.replace(/"/g, '""')}"`;
  }
  return neutralized;
}
