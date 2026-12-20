import React, { createContext, useContext, useEffect, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { io, type Socket } from 'socket.io-client';
import type { UserRole } from '@civicsense/shared';
import { toast } from 'sonner';
import { api } from '@/services/api';

export interface AuthUser {
  _id: string;
  name: string;
  email: string;
  role: UserRole;
  phone?: string;
  locality?: string;
  wardId?: string;
  departmentId?: string;
  preferredLanguage?: 'en' | 'hi' | 'mr';
  isDemo?: boolean;
}

interface AuthContextValue {
  user: AuthUser | null;
  loading: boolean;
  demoMode: boolean;
  socket: Socket | null;
  refreshUser: () => Promise<void>;
  login: (email: string, password: string) => Promise<AuthUser>;
  register: (payload: { name: string; email: string; password: string; phone?: string; locality?: string }) => Promise<AuthUser>;
  demoLogin: (role: UserRole) => Promise<AuthUser>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function getHomePathForRole(role?: UserRole): string {
  switch (role) {
    case 'officer':
      return '/officer/command-center';
    case 'worker':
      return '/worker/dashboard';
    case 'admin':
      return '/admin/dashboard';
    case 'citizen':
    default:
      return '/citizen/dashboard';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [demoMode, setDemoMode] = useState(true);
  const [socket, setSocket] = useState<Socket | null>(null);
  const queryClient = useQueryClient();

  const refreshUser = async () => {
    try {
      const res = await api.get<{ user: AuthUser | null; demoMode: boolean }>('/auth/session');
      setUser(res.data?.user ?? null);
      setDemoMode(Boolean(res.data?.demoMode));
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    refreshUser();
  }, []);

  // Connect Socket.IO whenever auth state stabilizes
  useEffect(() => {
    const url = import.meta.env.VITE_SOCKET_URL || window.location.origin;
    const sock = io(url, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      autoConnect: true,
    });
    setSocket(sock);

    sock.on('notification:new', (payload: { title?: string; message?: string; severity?: string }) => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
      if (payload.title) {
        if (payload.severity === 'critical') toast.error(payload.title, { description: payload.message });
        else if (payload.severity === 'success') toast.success(payload.title, { description: payload.message });
        else toast.info(payload.title, { description: payload.message });
      }
    });

    sock.on('issue:created', () => {
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    });
    sock.on('issue:priority_updated', () => {
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      queryClient.invalidateQueries({ queryKey: ['issue'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    });
    sock.on('issue:status_updated', () => {
      queryClient.invalidateQueries({ queryKey: ['issues'] });
      queryClient.invalidateQueries({ queryKey: ['issue'] });
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    });
    sock.on('verification:submitted', () => {
      queryClient.invalidateQueries({ queryKey: ['verification-queue'] });
      queryClient.invalidateQueries({ queryKey: ['issues'] });
    });
    sock.on('metrics:updated', () => {
      queryClient.invalidateQueries({ queryKey: ['analytics'] });
    });

    return () => {
      sock.disconnect();
    };
  }, [user?._id, queryClient]);

  const login = async (email: string, password: string) => {
    const res = await api.post<{ user: AuthUser }>('/auth/login', { email, password });
    setUser(res.data!.user);
    return res.data!.user;
  };

  const register = async (payload: { name: string; email: string; password: string; phone?: string; locality?: string }) => {
    const res = await api.post<{ user: AuthUser }>('/auth/register', payload);
    setUser(res.data!.user);
    return res.data!.user;
  };

  const demoLogin = async (role: UserRole) => {
    const res = await api.post<{ user: AuthUser }>('/auth/demo-login', { role });
    setUser(res.data!.user);
    return res.data!.user;
  };

  const logout = async () => {
    await api.post('/auth/logout').catch(() => {});
    setUser(null);
    queryClient.clear();
  };

  return (
    <AuthContext.Provider value={{ user, loading, demoMode, socket, refreshUser, login, register, demoLogin, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
