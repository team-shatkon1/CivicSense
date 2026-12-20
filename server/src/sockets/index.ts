import type { Server as HttpServer } from 'node:http';
import { Server as SocketServer } from 'socket.io';
import jwt from 'jsonwebtoken';
import cookie from 'node:querystring';
import { env } from '../config/env.js';
import { AUTH_COOKIE_NAME, type AuthJwtPayload } from '../middleware/auth.js';

let ioInstance: SocketServer | null = null;

function parseCookies(cookieHeader?: string): Record<string, string> {
  if (!cookieHeader) return {};
  const result: Record<string, string> = {};
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    result[key] = val;
  }
  return result;
}

export function initSocket(server: HttpServer): SocketServer {
  const io = new SocketServer(server, {
    cors: {
      origin: env.corsOrigins,
      credentials: true,
    },
  });

  io.on('connection', (socket) => {
    // Public room receives sanitized city-wide aggregate updates only
    socket.join('public');

    try {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      const token = cookies[AUTH_COOKIE_NAME];
      if (token) {
        const payload = jwt.verify(token, env.jwtSecret) as AuthJwtPayload;
        socket.join(`user:${payload.sub}`);
        socket.join(`role:${payload.role}`);
        if (payload.role === 'officer' || payload.role === 'admin') {
          socket.join('staff');
        }
        socket.data.userId = payload.sub;
        socket.data.role = payload.role;
      }
    } catch {
      // Unauthenticated socket remains restricted to 'public' room only
    }

    socket.on('disconnect', () => {
      // noop
    });
  });

  // Avoid unused import warning
  void cookie;

  ioInstance = io;
  return io;
}

export function getIO(): SocketServer | null {
  return ioInstance;
}

export function emitToStaff(event: string, payload: unknown): void {
  ioInstance?.to('staff').emit(event, payload);
}

export function emitToUser(userId: string, event: string, payload: unknown): void {
  ioInstance?.to(`user:${userId}`).emit(event, payload);
}

export function emitToPublic(event: string, payload: unknown): void {
  ioInstance?.to('public').emit(event, payload);
}

export function emitToRole(role: string, event: string, payload: unknown): void {
  ioInstance?.to(`role:${role}`).emit(event, payload);
}
