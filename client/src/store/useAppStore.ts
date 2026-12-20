import { create } from 'zustand';
import type { WeatherScenario } from '@civicsense/shared';

interface ReportDraft {
  title: string;
  description: string;
  category: string;
  severity: number;
  address: string;
  landmark: string;
  lat: number;
  lng: number;
  images: Array<{ url: string; caption?: string; isSample?: boolean }>;
  updatedAt: string;
}

interface AppState {
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  language: 'en' | 'hi' | 'mr';
  setLanguage: (lang: 'en' | 'hi' | 'mr') => void;
  commandOpen: boolean;
  setCommandOpen: (open: boolean) => void;
  monsoonMode: boolean;
  setMonsoonMode: (enabled: boolean) => void;
  monsoonScenario: WeatherScenario;
  setMonsoonScenario: (scenario: WeatherScenario) => void;
  sidebarCollapsed: boolean;
  toggleSidebar: () => void;
  selectedMapIssueId: string | null;
  setSelectedMapIssueId: (id: string | null) => void;
  reportDraft: ReportDraft | null;
  saveReportDraft: (draft: ReportDraft) => void;
  clearReportDraft: () => void;
}

function getInitialTheme(): 'light' | 'dark' {
  if (typeof window === 'undefined') return 'light';
  const stored = localStorage.getItem('civicsense_theme');
  if (stored === 'dark' || stored === 'light') return stored;
  return 'light';
}

function getInitialDraft(): ReportDraft | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem('civicsense_report_draft');
    return raw ? (JSON.parse(raw) as ReportDraft) : null;
  } catch {
    return null;
  }
}

export const useAppStore = create<AppState>((set) => ({
  theme: getInitialTheme(),
  toggleTheme: () =>
    set((s) => {
      const next = s.theme === 'light' ? 'dark' : 'light';
      localStorage.setItem('civicsense_theme', next);
      document.documentElement.classList.toggle('dark', next === 'dark');
      return { theme: next };
    }),
  language: (typeof window !== 'undefined' ? (localStorage.getItem('civicsense_lang') as 'en' | 'hi' | 'mr') : 'en') || 'en',
  setLanguage: (lang) => {
    localStorage.setItem('civicsense_lang', lang);
    set({ language: lang });
  },
  commandOpen: false,
  setCommandOpen: (open) => set({ commandOpen: open }),
  monsoonMode: false,
  setMonsoonMode: (enabled) => set({ monsoonMode: enabled }),
  monsoonScenario: 'normal',
  setMonsoonScenario: (scenario) => set({ monsoonScenario: scenario, monsoonMode: scenario !== 'normal' }),
  sidebarCollapsed: false,
  toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
  selectedMapIssueId: null,
  setSelectedMapIssueId: (id) => set({ selectedMapIssueId: id }),
  reportDraft: getInitialDraft(),
  saveReportDraft: (draft) => {
    localStorage.setItem('civicsense_report_draft', JSON.stringify(draft));
    set({ reportDraft: draft });
  },
  clearReportDraft: () => {
    localStorage.removeItem('civicsense_report_draft');
    set({ reportDraft: null });
  },
}));
