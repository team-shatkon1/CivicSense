import { format, formatDistanceToNow } from 'date-fns';
import type { IssueStatus, PriorityLevel } from '@civicsense/shared';

export function formatDateShort(date?: string | Date | null): string {
  if (!date) return '—';
  try {
    return format(new Date(date), 'dd MMM yyyy');
  } catch {
    return '—';
  }
}

export function formatDateTime(date?: string | Date | null): string {
  if (!date) return '—';
  try {
    return format(new Date(date), 'dd MMM, HH:mm');
  } catch {
    return '—';
  }
}

export function formatRelative(date?: string | Date | null): string {
  if (!date) return '—';
  try {
    return formatDistanceToNow(new Date(date), { addSuffix: true });
  } catch {
    return '—';
  }
}

export function formatSlaRemaining(deadline?: string | Date | null, inactive?: boolean): {
  label: string;
  breached: boolean;
  urgent: boolean;
} {
  if (inactive) return { label: '—', breached: false, urgent: false };
  if (!deadline) return { label: 'No SLA', breached: false, urgent: false };
  const diffMs = new Date(deadline).getTime() - Date.now();
  const absHours = Math.abs(diffMs) / 3600000;
  if (diffMs < 0) {
    const label = absHours >= 48 ? `${Math.round(absHours / 24)}d overdue` : `${Math.round(absHours)}h overdue`;
    return { label, breached: true, urgent: true };
  }
  const label = absHours >= 48 ? `${Math.round(absHours / 24)}d left` : absHours < 1 ? `${Math.max(1, Math.round(absHours * 60))}m left` : `${Math.round(absHours)}h left`;
  return { label, breached: false, urgent: absHours <= 4 };
}

export const PRIORITY_STYLE: Record<PriorityLevel, { label: string; dot: string; badge: string; hex: string }> = {
  critical: {
    label: 'Critical',
    dot: 'bg-[#DC2626]',
    badge: 'bg-red-50 text-[#B91C1C] border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900/70',
    hex: '#DC2626',
  },
  high: {
    label: 'High',
    dot: 'bg-[#EA580C]',
    badge: 'bg-orange-50 text-[#C2410C] border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900/70',
    hex: '#EA580C',
  },
  medium: {
    label: 'Medium',
    dot: 'bg-[#CA8A04]',
    badge: 'bg-amber-50 text-[#A16207] border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900/70',
    hex: '#CA8A04',
  },
  low: {
    label: 'Low',
    dot: 'bg-[#16A34A]',
    badge: 'bg-green-50 text-[#15803D] border-green-200 dark:bg-green-950/50 dark:text-green-300 dark:border-green-900/70',
    hex: '#16A34A',
  },
};

export const STATUS_STYLE: Record<IssueStatus, { label: string; badge: string }> = {
  reported: {
    label: 'Reported',
    badge: 'bg-slate-100 text-slate-700 border-slate-200 dark:bg-slate-800/70 dark:text-slate-300 dark:border-slate-700',
  },
  under_review: {
    label: 'Under Review',
    badge: 'bg-blue-50 text-[#1D4ED8] border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-900',
  },
  assigned: {
    label: 'Assigned',
    badge: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-900',
  },
  in_progress: {
    label: 'In Progress',
    badge: 'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-900',
  },
  awaiting_verification: {
    label: 'Awaiting Review',
    badge: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-900',
  },
  resolved: {
    label: 'Resolved',
    badge: 'bg-teal-50 text-[#0F766E] border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-900',
  },
  closed: {
    label: 'Closed',
    badge: 'bg-teal-50 text-[#0F766E] border-teal-200 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-900',
  },
  rejected: {
    label: 'Rejected',
    badge: 'bg-red-50 text-red-700 border-red-200 dark:bg-red-950/50 dark:text-red-300 dark:border-red-900',
  },
  duplicate: {
    label: 'Duplicate',
    badge: 'bg-slate-100 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-400 dark:border-slate-700',
  },
  reopened: {
    label: 'Reopened',
    badge: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-900',
  },
};

export function formatCategory(cat?: string): string {
  if (!cat) return 'Other';
  return cat
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

export function compressImageFile(file: File, maxDim = 1400, quality = 0.82): Promise<File> {
  return new Promise((resolve) => {
    if (!file.type.startsWith('image/') || file.size < 350 * 1024) {
      return resolve(file);
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(file);
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            if (!blob) return resolve(file);
            resolve(new File([blob], file.name.replace(/\.\w+$/, '.jpg'), { type: 'image/jpeg' }));
          },
          'image/jpeg',
          quality
        );
      };
      img.onerror = () => resolve(file);
      img.src = String(reader.result);
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}
