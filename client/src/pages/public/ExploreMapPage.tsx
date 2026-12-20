import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Layers, List, Map as MapIcon, X } from 'lucide-react';
import { CATEGORY_LABELS, ISSUE_CATEGORIES } from '@civicsense/shared';
import { api } from '@/services/api';
import { CivicMap, type MapAssetItem, type MapIssueItem, type MapWardItem } from '@/components/maps/CivicMap';
import { Button, DemoBadge, PriorityBadge, Select, StatusBadge } from '@/components/ui/primitives';
import { formatCategory } from '@/utils/format';

export function ExploreMapPage() {
  const [category, setCategory] = useState('all');
  const [priority, setPriority] = useState('all');
  const [wardId, setWardId] = useState('all');
  const [view, setView] = useState<'map' | 'list'>('map');
  const [showWards, setShowWards] = useState(true);
  const [showCorridors, setShowCorridors] = useState(true);
  const [selected, setSelected] = useState<MapIssueItem | null>(null);

  const params = new URLSearchParams({ limit: '250', sort: 'priority' });
  if (category !== 'all') params.set('category', category);
  if (priority !== 'all') params.set('priorityLevel', priority);
  if (wardId !== 'all') params.set('wardId', wardId);

  const { data: issuesRes } = useQuery({
    queryKey: ['issues', 'explore', category, priority, wardId],
    queryFn: () => api.get<MapIssueItem[]>(`/issues?${params.toString()}`),
  });
  const { data: wardsRes } = useQuery({
    queryKey: ['wards'],
    queryFn: () => api.get<MapWardItem[]>('/wards'),
  });
  const { data: assetsRes } = useQuery({
    queryKey: ['assets'],
    queryFn: () => api.get<MapAssetItem[]>('/assets'),
  });

  const issues = issuesRes?.data ?? [];

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-[24px] font-bold text-text-primary">Explore City Map</h1>
            <DemoBadge label="Privacy-generalized locations (~200m)" />
          </div>
          <p className="text-[13px] text-text-secondary">
            Showing {issues.length} public civic reports across Pune demonstration wards.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={wardId} onChange={(e) => setWardId(e.target.value)} className="w-40">
            <option value="all">All Wards</option>
            {(wardsRes?.data ?? []).map((w) => (
              <option key={w._id} value={w._id}>{w.name}</option>
            ))}
          </Select>
          <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-44">
            <option value="all">All Categories</option>
            {ISSUE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
            ))}
          </Select>
          <Select value={priority} onChange={(e) => setPriority(e.target.value)} className="w-36">
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </Select>
          <div className="inline-flex rounded-md border border-border bg-surface p-0.5">
            <button onClick={() => setView('map')} className={`flex h-7 items-center gap-1 rounded px-2 text-[12px] font-medium ${view === 'map' ? 'bg-brand text-brand-fg' : 'text-text-secondary'}`}>
              <MapIcon className="h-3.5 w-3.5" /> Map
            </button>
            <button onClick={() => setView('list')} className={`flex h-7 items-center gap-1 rounded px-2 text-[12px] font-medium ${view === 'list' ? 'bg-brand text-brand-fg' : 'text-text-secondary'}`}>
              <List className="h-3.5 w-3.5" /> List
            </button>
          </div>
        </div>
      </div>

      {view === 'map' ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className={selected ? 'lg:col-span-8' : 'lg:col-span-12'}>
            <div className="relative overflow-hidden rounded-xl border border-border bg-surface">
              <div className="absolute left-3 top-3 z-[400] flex items-center gap-1.5 rounded-md border border-border bg-surface/95 px-2.5 py-1.5 text-[11.5px] shadow-sm">
                <Layers className="h-3.5 w-3.5 text-text-secondary" />
                <label className="inline-flex cursor-pointer items-center gap-1">
                  <input type="checkbox" checked={showWards} onChange={(e) => setShowWards(e.target.checked)} />
                  Wards
                </label>
                <label className="ml-2 inline-flex cursor-pointer items-center gap-1">
                  <input type="checkbox" checked={showCorridors} onChange={(e) => setShowCorridors(e.target.checked)} />
                  Corridors
                </label>
              </div>
              <CivicMap
                issues={issues}
                wards={wardsRes?.data ?? []}
                assets={assetsRes?.data ?? []}
                selectedIssueId={selected?._id}
                onSelectIssue={setSelected}
                showWards={showWards}
                showCorridors={showCorridors}
                showAssets
                height="620px"
              />
            </div>
          </div>

          {selected && (
            <aside className="rounded-xl border border-border bg-surface p-4 lg:col-span-4">
              <div className="flex items-start justify-between gap-2">
                <span className="mono-id text-[11.5px] font-semibold text-brand">{selected.complaintId}</span>
                <button onClick={() => setSelected(null)} className="text-text-secondary hover:text-text-primary" aria-label="Close panel">
                  <X className="h-4 w-4" />
                </button>
              </div>
              <h2 className="mt-1.5 text-[16px] font-semibold text-text-primary">{selected.title}</h2>
              <div className="mt-2 flex flex-wrap gap-1.5">
                <PriorityBadge level={selected.priorityLevel} score={selected.priorityScore} showScore />
                <StatusBadge status={selected.status} />
              </div>
              <dl className="mt-4 space-y-2 border-t border-border pt-3 text-[13px]">
                <div className="flex justify-between">
                  <dt className="text-text-secondary">Category</dt>
                  <dd className="font-medium">{formatCategory(selected.category)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-text-secondary">Ward</dt>
                  <dd className="font-medium">{selected.wardName ?? 'Pune'}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-text-secondary">Citizen supporters</dt>
                  <dd className="tabular-nums font-medium">{selected.uniqueSupportCount ?? 1}</dd>
                </div>
                {selected.emergencyCorridorImpact?.isAffected && (
                  <div className="rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-[12px] text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                    Near emergency corridor: {selected.emergencyCorridorImpact.corridorName}
                  </div>
                )}
              </dl>
              <Link to={`/track?id=${selected.complaintId}`} className="mt-5 block">
                <Button className="w-full">Open Tracking Timeline</Button>
              </Link>
            </aside>
          )}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-surface-muted/70 text-[11.5px] uppercase text-text-secondary">
              <tr>
                <th className="px-4 py-2.5">ID</th>
                <th className="px-4 py-2.5">Issue</th>
                <th className="px-4 py-2.5">Ward</th>
                <th className="px-4 py-2.5">Category</th>
                <th className="px-4 py-2.5">Priority</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {issues.map((i) => (
                <tr key={i._id} className="hover:bg-surface-muted/40">
                  <td className="mono-id px-4 py-2.5 text-[12px] font-medium text-brand">{i.complaintId}</td>
                  <td className="px-4 py-2.5 font-medium text-text-primary">{i.title}</td>
                  <td className="px-4 py-2.5 text-text-secondary">{i.wardName}</td>
                  <td className="px-4 py-2.5 text-text-secondary">{formatCategory(i.category)}</td>
                  <td className="px-4 py-2.5"><PriorityBadge level={i.priorityLevel} score={i.priorityScore} showScore /></td>
                  <td className="px-4 py-2.5"><StatusBadge status={i.status} /></td>
                  <td className="px-4 py-2.5 text-right">
                    <Link to={`/track?id=${i.complaintId}`} className="font-medium text-brand hover:underline">Track</Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
