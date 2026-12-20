import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Command } from 'cmdk';
import { Building2, FileText, MapPin, Search, Shield, Sparkles } from 'lucide-react';
import { useAppStore } from '@/store/useAppStore';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/services/api';
import { PriorityBadge } from './primitives';
import type { PriorityLevel } from '@civicsense/shared';

interface SearchResults {
  issues: Array<{ _id: string; complaintId: string; title: string; wardName?: string; priorityLevel: PriorityLevel }>;
  wards: Array<{ _id: string; name: string; code: string; zone: string }>;
  departments: Array<{ _id: string; name: string; code: string }>;
}

export function CommandPalette() {
  const { commandOpen, setCommandOpen } = useAppStore();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResults>({ issues: [], wards: [], departments: [] });

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen(!commandOpen);
      } else if (e.key === 'Escape') {
        setCommandOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [commandOpen, setCommandOpen]);

  useEffect(() => {
    if (!commandOpen || !user || query.trim().length < 2) {
      setResults({ issues: [], wards: [], departments: [] });
      return;
    }
    const timer = setTimeout(async () => {
      try {
        const res = await api.get<SearchResults>(`/global-search?q=${encodeURIComponent(query.trim())}`);
        if (res.data) setResults(res.data);
      } catch {
        // ignore search errors
      }
    }, 220);
    return () => clearTimeout(timer);
  }, [query, commandOpen, user]);

  if (!commandOpen) return null;

  const go = (path: string) => {
    setCommandOpen(false);
    setQuery('');
    navigate(path);
  };

  const issueBase =
    user?.role === 'officer' || user?.role === 'admin'
      ? '/officer/complaints'
      : user?.role === 'worker'
        ? '/worker/tasks'
        : '/citizen/complaints';

  return (
    <div
      className="fixed inset-0 z-[1200] flex items-start justify-center bg-[#102A2B]/40 px-4 pt-[12vh] backdrop-blur-[2px]"
      onClick={() => setCommandOpen(false)}
    >
      <div
        className="w-full max-w-xl overflow-hidden rounded-xl border border-border bg-surface shadow-panel"
        onClick={(e) => e.stopPropagation()}
      >
        <Command label="Global Search" shouldFilter={false}>
          <div className="flex items-center gap-2.5 border-b border-border px-3.5 py-2.5">
            <Search className="h-4 w-4 text-text-secondary" />
            <Command.Input
              value={query}
              onValueChange={setQuery}
              placeholder="Search complaints, IDs, wards, departments..."
              className="w-full bg-transparent text-[14px] text-text-primary placeholder:text-text-secondary focus:outline-none"
              autoFocus
            />
            <kbd className="rounded border border-border bg-surface-muted px-1.5 py-0.5 font-mono text-[10px] text-text-secondary">
              ESC
            </kbd>
          </div>
          <Command.List className="max-h-[380px] overflow-y-auto p-2">
            <Command.Empty className="py-6 text-center text-[13px] text-text-secondary">
              {query.length < 2 ? 'Type at least 2 characters or choose a quick action.' : 'No matching records.'}
            </Command.Empty>

            {results.issues.length > 0 && (
              <Command.Group heading="Complaints" className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                {results.issues.map((issue) => (
                  <Command.Item
                    key={issue._id}
                    onSelect={() => go(`${issueBase}/${issue._id}`)}
                    className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2.5 py-2 text-[13px] text-text-primary aria-selected:bg-surface-muted"
                  >
                    <span className="flex min-w-0 items-center gap-2">
                      <FileText className="h-3.5 w-3.5 shrink-0 text-text-secondary" />
                      <span className="mono-id text-[12px] text-brand">{issue.complaintId}</span>
                      <span className="truncate">{issue.title}</span>
                    </span>
                    <PriorityBadge level={issue.priorityLevel} />
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {results.wards.length > 0 && (
              <Command.Group heading="Wards" className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                {results.wards.map((w) => (
                  <Command.Item
                    key={w._id}
                    onSelect={() =>
                      go(
                        user?.role === 'officer' || user?.role === 'admin'
                          ? `/officer/command-center?ward=${w._id}`
                          : `/explore`
                      )
                    }
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-text-primary aria-selected:bg-surface-muted"
                  >
                    <MapPin className="h-3.5 w-3.5 text-text-secondary" />
                    <span>{w.name}</span>
                    <span className="text-[11.5px] text-text-secondary">{w.zone}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            {results.departments.length > 0 && (
              <Command.Group heading="Departments" className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                {results.departments.map((d) => (
                  <Command.Item
                    key={d._id}
                    onSelect={() => go('/officer/complaints')}
                    className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-text-primary aria-selected:bg-surface-muted"
                  >
                    <Building2 className="h-3.5 w-3.5 text-text-secondary" />
                    <span>{d.name}</span>
                    <span className="mono-id text-[11px] text-text-secondary">{d.code}</span>
                  </Command.Item>
                ))}
              </Command.Group>
            )}

            <Command.Group heading="Quick Navigation" className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
              <Command.Item onSelect={() => go('/explore')} className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-text-primary aria-selected:bg-surface-muted">
                <MapPin className="h-3.5 w-3.5 text-text-secondary" /> Explore Public Map
              </Command.Item>
              <Command.Item onSelect={() => go('/transparency')} className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-text-primary aria-selected:bg-surface-muted">
                <Shield className="h-3.5 w-3.5 text-text-secondary" /> Public Transparency Dashboard
              </Command.Item>
              {(user?.role === 'officer' || user?.role === 'admin') && (
                <>
                  <Command.Item onSelect={() => go('/officer/command-center')} className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-text-primary aria-selected:bg-surface-muted">
                    <MapPin className="h-3.5 w-3.5 text-brand" /> Officer Command Center
                  </Command.Item>
                  <Command.Item onSelect={() => go('/officer/copilot')} className="flex cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-[13px] text-text-primary aria-selected:bg-surface-muted">
                    <Sparkles className="h-3.5 w-3.5 text-brand" /> CivicSense AI Copilot
                  </Command.Item>
                </>
              )}
            </Command.Group>
          </Command.List>
        </Command>
      </div>
    </div>
  );
}
