import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  CloudRain,
  ExternalLink,
  Filter,
  Layers,
  List,
  Map as MapIcon,
  ShieldAlert,
  ThumbsUp,
  X,
} from 'lucide-react';
import { toast } from 'sonner';
import {
  CATEGORY_LABELS,
  ISSUE_CATEGORIES,
  WEATHER_SCENARIO_CONFIG,
  type PriorityBreakdown,
  type PriorityLevel,
  type WeatherScenario,
} from '@civicsense/shared';
import { api } from '@/services/api';
import { useAppStore } from '@/store/useAppStore';
import {
  CivicMap,
  type MapAssetItem,
  type MapIssueItem,
  type MapWardItem,
} from '@/components/maps/CivicMap';
import { PriorityBreakdownPanel } from '@/components/ui/PriorityBreakdownPanel';
import { Button, PriorityBadge, Select, StatusBadge } from '@/components/ui/primitives';
import { formatCategory, formatDateTime, formatSlaRemaining } from '@/utils/format';

interface FullIssue extends MapIssueItem {
  description?: string;
  severity?: number;
  slaDeadline?: string;
  slaBreached?: boolean;
  images?: Array<{ url: string }>;
  priorityBreakdown?: PriorityBreakdown;
  departmentId?: { _id: string; name: string; shortName: string };
  assignedWorkerId?: { _id: string; name: string };
  nearestEssentialService?: { name: string; type: string; distanceMeters: number };
  recurrenceInformation?: { nearbyCount90d: number; isRecurring: boolean };
}

interface SimIssue {
  issueId: string;
  afterScore: number;
  afterLevel: PriorityLevel;
  beforeScore: number;
  delta: number;
  becameCritical: boolean;
}

export function CommandCenterPage() {
  const qc = useQueryClient();
  const [params] = useSearchParams();
  const { monsoonScenario, setMonsoonScenario } = useAppStore();

  const [wardId, setWardId] = useState(params.get('ward') || 'all');
  const [category, setCategory] = useState('all');
  const [priority, setPriority] = useState('all');
  const [status, setStatus] = useState('all');
  const [overdueOnly, setOverdueOnly] = useState(false);
  const [recurringOnly, setRecurringOnly] = useState(false);
  const [search, setSearch] = useState('');
  const [showFilters, setShowFilters] = useState(false);
  const [showLayers, setShowLayers] = useState(false);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const [queueOpen, setQueueOpen] = useState(true);

  const [layers, setLayers] = useState({
    clusters: true,
    heatmap: false,
    wards: true,
    assets: true,
    corridors: true,
    monsoonZones: false,
  });

  const [selectedId, setSelectedId] = useState<string | null>(params.get('issue') || null);
  const [assignWorkerId, setAssignWorkerId] = useState('');

  const queryStr = useMemo(() => {
    const p = new URLSearchParams({ limit: '250', sort: 'priority' });
    if (wardId !== 'all') p.set('wardId', wardId);
    if (category !== 'all') p.set('category', category);
    if (priority !== 'all') p.set('priorityLevel', priority);
    if (status !== 'all') p.set('status', status);
    if (overdueOnly) p.set('overdue', 'true');
    if (recurringOnly) p.set('recurring', 'true');
    if (search.trim()) p.set('search', search.trim());
    return p.toString();
  }, [wardId, category, priority, status, overdueOnly, recurringOnly, search]);

  const { data: issuesRes } = useQuery({
    queryKey: ['issues', 'command-center', queryStr],
    queryFn: () => api.get<FullIssue[]>(`/issues?${queryStr}`),
  });
  const { data: wardsRes } = useQuery({
    queryKey: ['wards'],
    queryFn: () => api.get<MapWardItem[]>('/wards'),
  });
  const { data: assetsRes } = useQuery({
    queryKey: ['assets'],
    queryFn: () => api.get<MapAssetItem[]>('/assets'),
  });
  const { data: workersRes } = useQuery({
    queryKey: ['workers'],
    queryFn: () => api.get<Array<{ _id: string; name: string; activeTasks: number; department?: { shortName: string } }>>('/workers'),
  });

  // Isolated Monsoon Simulation overlay (does NOT mutate DB records!)
  const { data: simRes } = useQuery({
    queryKey: ['monsoon-sim', monsoonScenario, wardId],
    queryFn: () =>
      api.post<{
        comparison: { newCriticalCount: number; escalatedCount: number };
        allSimulated: SimIssue[];
      }>('/monsoon/simulate', {
        scenario: monsoonScenario,
        ...(wardId !== 'all' ? { wardId } : {}),
      }),
    enabled: monsoonScenario !== 'normal',
  });

  const simMap = useMemo(() => {
    const m = new Map<string, SimIssue>();
    if (monsoonScenario !== 'normal' && simRes?.data?.allSimulated) {
      for (const s of simRes.data.allSimulated) m.set(s.issueId, s);
    }
    return m;
  }, [simRes, monsoonScenario]);

  // Overlay projected monsoon scores cleanly without altering real DB state
  const displayIssues: FullIssue[] = useMemo(() => {
    const base = issuesRes?.data ?? [];
    if (monsoonScenario === 'normal' || simMap.size === 0) return base;
    return base
      .map((i) => {
        const s = simMap.get(i._id);
        if (!s) return i;
        return {
          ...i,
          priorityScore: s.afterScore,
          priorityLevel: s.afterLevel,
        };
      })
      .sort((a, b) => b.priorityScore - a.priorityScore);
  }, [issuesRes, simMap, monsoonScenario]);

  const selectedIssue = displayIssues.find((i) => i._id === selectedId) ?? null;

  const { data: detailRes } = useQuery({
    queryKey: ['issue', selectedId],
    queryFn: () =>
      api.get<{
        issue: FullIssue;
        timeline: Array<{ action: string; note?: string; actorName: string; createdAt: string }>;
        priorityHistory: Array<{ previousScore: number; newScore: number; reason: string; createdAt: string }>;
      }>(`/issues/${selectedId}`),
    enabled: Boolean(selectedId),
  });

  const assignMut = useMutation({
    mutationFn: () =>
      api.post(`/issues/${selectedId}/assign`, {
        workerId: assignWorkerId,
        note: 'Assigned directly from Officer Command Center.',
      }),
    onSuccess: () => {
      toast.success('Field worker assigned & notified.');
      setAssignWorkerId('');
      qc.invalidateQueries({ queryKey: ['issues'] });
      qc.invalidateQueries({ queryKey: ['issue', selectedId] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const criticalCount = displayIssues.filter(
    (i) => i.priorityLevel === 'critical' && !['resolved', 'closed', 'duplicate'].includes(i.status)
  ).length;
  const overdueCount = displayIssues.filter((i) => i.slaBreached && !['resolved', 'closed', 'rejected', 'duplicate'].includes(i.status)).length;
  const corridorCount = displayIssues.filter((i) => i.emergencyCorridorImpact?.isAffected && !['resolved', 'closed', 'rejected', 'duplicate'].includes(i.status)).length;

  const selectScenario = (sc: WeatherScenario) => {
    setMonsoonScenario(sc);
    if (sc !== 'normal') {
      setLayers((l) => ({ ...l, monsoonZones: true, corridors: true }));
      toast.info(`${WEATHER_SCENARIO_CONFIG[sc].label} simulation enabled (isolated from live DB).`);
    } else {
      setLayers((l) => ({ ...l, monsoonZones: false }));
    }
  };

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* ── Slim Top Operational Toolbar ──────────────────────────────── */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-heading text-[14.5px] font-bold text-text-primary">Command Center</span>
          <span className="hidden h-4 w-px bg-border sm:inline-block" />
          <div className="flex items-center gap-2 text-[11.5px]">
            <span className="h-6 inline-flex items-center rounded border border-border bg-surface-muted px-2 font-medium text-text-primary tabular-nums">
              {displayIssues.length} shown
            </span>
            <span className="h-6 inline-flex items-center rounded border border-red-200 bg-red-50 px-2 font-medium text-[#B91C1C] tabular-nums dark:border-red-900 dark:bg-red-950/60 dark:text-red-300">
              {criticalCount} critical
            </span>
            <span className="hidden h-6 items-center rounded border border-orange-200 bg-orange-50 px-2 font-medium text-[#C2410C] tabular-nums sm:inline-flex dark:border-orange-900 dark:bg-orange-950/60 dark:text-orange-300">
              {overdueCount} overdue
            </span>
            {corridorCount > 0 && (
              <span className="hidden h-6 items-center gap-1 rounded border border-blue-200 bg-blue-50 px-2 font-medium text-[#1D4ED8] md:inline-flex dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-300">
                <ShieldAlert className="h-3 w-3" /> {corridorCount} corridor
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Monsoon Quick Switcher */}
          <div className="flex items-center gap-1 rounded-md border border-border bg-bg px-1.5 py-0.5">
            <CloudRain className={`h-3.5 w-3.5 ${monsoonScenario !== 'normal' ? 'text-[#2563EB]' : 'text-text-secondary'}`} />
            <select
              aria-label="Monsoon Rainfall Simulation"
              value={monsoonScenario}
              onChange={(e) => selectScenario(e.target.value as WeatherScenario)}
              className="bg-transparent text-[11.5px] font-medium text-text-primary focus:outline-none"
            >
              <option value="normal">Normal Weather</option>
              <option value="light">Light Rain Sim</option>
              <option value="heavy">Heavy Rain Sim</option>
              <option value="extreme">Extreme Rain Sim</option>
            </select>
          </div>

          <Button size="xs" variant={showFilters ? 'primary' : 'secondary'} onClick={() => setShowFilters(!showFilters)}>
            <Filter className="h-3.5 w-3.5" /> Filters
          </Button>
          <Button size="xs" variant={showLayers ? 'primary' : 'secondary'} onClick={() => setShowLayers(!showLayers)}>
            <Layers className="h-3.5 w-3.5" /> Layers
          </Button>
          <Button size="xs" variant="secondary" onClick={() => setQueueOpen(!queueOpen)} className="hidden md:inline-flex">
            {queueOpen ? 'Hide Queue' : 'Priority Queue'}
          </Button>
          <div className="inline-flex rounded-md border border-border bg-bg p-0.5">
            <button onClick={() => setViewMode('map')} className={`rounded px-1.5 py-0.5 text-[11.5px] ${viewMode === 'map' ? 'bg-surface font-semibold shadow-xs' : 'text-text-secondary'}`} aria-label="Map view">
              <MapIcon className="h-3.5 w-3.5" />
            </button>
            <button onClick={() => setViewMode('list')} className={`rounded px-1.5 py-0.5 text-[11.5px] ${viewMode === 'list' ? 'bg-surface font-semibold shadow-xs' : 'text-text-secondary'}`} aria-label="List view">
              <List className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Expandable Filter Bar */}
      {showFilters && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border bg-bg px-3 py-2 text-[12px]">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter ID / title / street..."
            className="h-7 w-44 rounded-md border border-border bg-surface px-2 text-[12px]"
          />
          <select value={wardId} onChange={(e) => setWardId(e.target.value)} className="h-7 rounded-md border border-border bg-surface px-2">
            <option value="all">All Wards</option>
            {(wardsRes?.data ?? []).map((w) => <option key={w._id} value={w._id}>{w.name}</option>)}
          </select>
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="h-7 rounded-md border border-border bg-surface px-2">
            <option value="all">All Categories</option>
            {ISSUE_CATEGORIES.map((c) => <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>)}
          </select>
          <select value={priority} onChange={(e) => setPriority(e.target.value)} className="h-7 rounded-md border border-border bg-surface px-2">
            <option value="all">All Priorities</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="h-7 rounded-md border border-border bg-surface px-2">
            <option value="all">All Statuses</option>
            <option value="reported">Reported</option>
            <option value="under_review">Under Review</option>
            <option value="assigned">Assigned</option>
            <option value="in_progress">In Progress</option>
            <option value="awaiting_verification">Awaiting Review</option>
            <option value="resolved">Resolved</option>
          </select>
          <label className="inline-flex cursor-pointer items-center gap-1 font-medium">
            <input type="checkbox" checked={overdueOnly} onChange={(e) => setOverdueOnly(e.target.checked)} /> Overdue
          </label>
          <label className="inline-flex cursor-pointer items-center gap-1 font-medium">
            <input type="checkbox" checked={recurringOnly} onChange={(e) => setRecurringOnly(e.target.checked)} /> Recurring
          </label>
        </div>
      )}

      {/* Monsoon Active Isolation Banner */}
      {monsoonScenario !== 'normal' && simRes?.data && (
        <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-blue-200 bg-blue-50 px-3 py-1.5 text-[12px] text-blue-900 dark:border-blue-900 dark:bg-blue-950/50 dark:text-blue-200">
          <span className="flex items-center gap-2">
            <CloudRain className="h-4 w-4" />
            <strong>{WEATHER_SCENARIO_CONFIG[monsoonScenario].label} Simulation active</strong> — {simRes.data.comparison.newCriticalCount} new critical, {simRes.data.comparison.escalatedCount} escalated (isolated preview; DB unchanged).
          </span>
          <button onClick={() => selectScenario('normal')} className="font-semibold underline">Exit simulation</button>
        </div>
      )}

      {/* ── Main Split Operational Workspace ──────────────────────────── */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        {/* Left Priority Queue */}
        {queueOpen && viewMode === 'map' && (
          <aside className="hidden w-[290px] shrink-0 flex-col border-r border-border bg-surface md:flex">
            <div className="flex items-center justify-between border-b border-border px-3 py-2 text-[11.5px] font-semibold uppercase tracking-wide text-text-secondary">
              <span>Priority Action Queue</span>
              <span className="mono-id">{displayIssues.length}</span>
            </div>
            <div className="flex-1 divide-y divide-border overflow-y-auto">
              {displayIssues.slice(0, 60).map((issue) => {
                const sim = simMap.get(issue._id);
                const active = selectedId === issue._id;
                return (
                  <button
                    key={issue._id}
                    type="button"
                    onClick={() => setSelectedId(issue._id)}
                    className={`flex w-full flex-col items-start px-3 py-2.5 text-left transition-colors ${
                      active ? 'bg-brand-tint/70 border-l-2 border-l-brand' : 'hover:bg-surface-muted/50'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-1.5">
                      <span className="mono-id text-[10.5px] font-semibold text-brand">{issue.complaintId}</span>
                      <div className="flex items-center gap-1">
                        {sim && sim.delta > 0 && (
                          <span className="mono-id rounded bg-red-100 px-1 text-[10px] font-bold text-red-700">
                            +{sim.delta}
                          </span>
                        )}
                        <PriorityBadge level={issue.priorityLevel} score={issue.priorityScore} showScore />
                      </div>
                    </div>
                    <p className="mt-1 line-clamp-2 text-[12.5px] font-medium leading-snug text-text-primary">
                      {issue.title}
                    </p>
                    <div className="mt-1 flex w-full items-center justify-between text-[11px] text-text-secondary">
                      <span className="truncate">{issue.wardName} · {formatCategory(issue.category)}</span>
                      {issue.emergencyCorridorImpact?.isAffected && (
                        <ShieldAlert className="h-3 w-3 shrink-0 text-[#DC2626]" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </aside>
        )}

        {/* Map Canvas or Accessible List Fallback */}
        <div className="relative min-w-0 flex-1">
          {viewMode === 'map' ? (
            <>
              {showLayers && (
                <div className="absolute left-3 top-3 z-[450] w-52 space-y-1.5 rounded-lg border border-border bg-surface/97 p-3 text-[12px] shadow-panel">
                  <div className="mb-1 font-semibold text-text-primary">Map Layers</div>
                  {[
                    ['clusters', 'Marker clusters'],
                    ['heatmap', 'Density heatmap'],
                    ['wards', 'Ward boundaries'],
                    ['assets', 'Hospitals / Fire / Schools'],
                    ['corridors', 'Emergency corridors'],
                    ['monsoonZones', 'Monsoon risk zones'],
                  ].map(([key, label]) => (
                    <label key={key} className="flex cursor-pointer items-center gap-2">
                      <input
                        type="checkbox"
                        checked={layers[key as keyof typeof layers]}
                        onChange={(e) => setLayers((l) => ({ ...l, [key]: e.target.checked }))}
                      />
                      <span>{label}</span>
                    </label>
                  ))}
                </div>
              )}
              <CivicMap
                issues={displayIssues}
                wards={wardsRes?.data ?? []}
                assets={assetsRes?.data ?? []}
                selectedIssueId={selectedId}
                onSelectIssue={(i) => setSelectedId(i._id)}
                showClusters={layers.clusters}
                showHeatmap={layers.heatmap}
                showWards={layers.wards}
                showAssets={layers.assets}
                showCorridors={layers.corridors}
                showMonsoonZones={layers.monsoonZones}
                height="100%"
              />
            </>
          ) : (
            <div className="h-full overflow-auto p-3">
              <table className="w-full rounded-lg border border-border bg-surface text-left text-[12.5px]">
                <thead className="sticky top-0 bg-surface-muted text-[11px] uppercase text-text-secondary">
                  <tr>
                    <th className="px-3 py-2">ID</th>
                    <th className="px-3 py-2">Title</th>
                    <th className="px-3 py-2">Ward</th>
                    <th className="px-3 py-2">Priority</th>
                    <th className="px-3 py-2">Status</th>
                    <th className="px-3 py-2">SLA</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {displayIssues.map((i) => {
                    const sla = formatSlaRemaining(i.slaDeadline, ['resolved', 'closed'].includes(i.status));
                    return (
                      <tr key={i._id} onClick={() => setSelectedId(i._id)} className="cursor-pointer hover:bg-surface-muted/50">
                        <td className="mono-id px-3 py-2 font-medium text-brand">{i.complaintId}</td>
                        <td className="px-3 py-2 font-medium text-text-primary">{i.title}</td>
                        <td className="px-3 py-2 text-text-secondary">{i.wardName}</td>
                        <td className="px-3 py-2"><PriorityBadge level={i.priorityLevel} score={i.priorityScore} showScore /></td>
                        <td className="px-3 py-2"><StatusBadge status={i.status} /></td>
                        <td className={`px-3 py-2 text-[11.5px] ${sla.breached ? 'font-semibold text-[#DC2626]' : 'text-text-secondary'}`}>{sla.label}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Right Context-Aware Issue Details Drawer */}
        {selectedIssue && (
          <aside className="absolute inset-y-0 right-0 z-[500] flex w-full max-w-[380px] flex-col border-l border-border bg-surface shadow-panel lg:static lg:shadow-none">
            <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
              <span className="mono-id text-[12px] font-semibold text-brand">{selectedIssue.complaintId}</span>
              <button onClick={() => setSelectedId(null)} className="rounded p-1 text-text-secondary hover:bg-surface-muted hover:text-text-primary" aria-label="Close drawer">
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-4 pb-8">
              {(detailRes?.data?.issue?.images?.[0]?.url || selectedIssue.images?.[0]?.url) && (
                <img
                  src={detailRes?.data?.issue?.images?.[0]?.url || selectedIssue.images?.[0]?.url}
                  alt={selectedIssue.title}
                  className="aspect-[16/10] w-full rounded-lg border border-border object-cover"
                />
              )}

              <div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <PriorityBadge level={selectedIssue.priorityLevel} score={selectedIssue.priorityScore} showScore />
                  <StatusBadge status={selectedIssue.status} />
                  {simMap.get(selectedIssue._id)?.becameCritical && (
                    <span className="rounded-sm bg-red-600 px-1.5 py-0.5 text-[10.5px] font-semibold text-white">
                      Monsoon Critical
                    </span>
                  )}
                </div>
                <h2 className="mt-2 text-[15.5px] font-bold leading-snug text-text-primary">
                  {selectedIssue.title}
                </h2>
                <p className="mt-1 text-[12.5px] text-text-secondary">
                  {selectedIssue.address}
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 rounded-lg border border-border bg-bg p-2.5 text-center text-[11.5px]">
                <div>
                  <div className="text-text-secondary">Supporters</div>
                  <div className="mt-0.5 inline-flex items-center gap-1 font-semibold text-text-primary">
                    <ThumbsUp className="h-3 w-3 text-brand" /> {selectedIssue.uniqueSupportCount ?? 1}
                  </div>
                </div>
                <div>
                  <div className="text-text-secondary">Recurrence</div>
                  <div className="mt-0.5 font-semibold text-text-primary">
                    {selectedIssue.recurrenceInformation?.nearbyCount90d ?? 0} (90d)
                  </div>
                </div>
                <div>
                  <div className="text-text-secondary">SLA</div>
                  <div className={`mt-0.5 font-semibold ${selectedIssue.slaBreached ? 'text-[#DC2626]' : 'text-text-primary'}`}>
                    {formatSlaRemaining(selectedIssue.slaDeadline, ['resolved', 'closed'].includes(selectedIssue.status)).label}
                  </div>
                </div>
              </div>

              {selectedIssue.emergencyCorridorImpact?.isAffected && (
                <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                  <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>
                    Within <strong>{selectedIssue.emergencyCorridorImpact.distanceMeters}m</strong> of simulated corridor:{' '}
                    {selectedIssue.emergencyCorridorImpact.corridorName}
                  </span>
                </div>
              )}

              {/* Quick Worker Assignment */}
              <div className="rounded-lg border border-border bg-bg p-3">
                <div className="mb-1.5 flex items-center justify-between text-[12px]">
                  <span className="font-semibold text-text-primary">Assign Field Worker</span>
                  <span className="text-text-secondary">{detailRes?.data?.issue?.assignedWorkerId?.name || 'Unassigned'}</span>
                </div>
                <div className="flex gap-2">
                  <Select value={assignWorkerId} onChange={(e) => setAssignWorkerId(e.target.value)} className="h-8 text-[12px]">
                    <option value="">Select worker...</option>
                    {(workersRes?.data ?? []).map((w) => (
                      <option key={w._id} value={w._id}>
                        {w.name} ({w.department?.shortName ?? 'Gen'} · {w.activeTasks})
                      </option>
                    ))}
                  </Select>
                  <Button
                    size="sm"
                    disabled={!assignWorkerId}
                    loading={assignMut.isPending}
                    onClick={() => assignMut.mutate()}
                  >
                    Assign
                  </Button>
                </div>
              </div>

              <PriorityBreakdownPanel
                breakdown={detailRes?.data?.issue?.priorityBreakdown ?? selectedIssue.priorityBreakdown}
                history={detailRes?.data?.priorityHistory}
                compact
              />

              {/* Compact Timeline */}
              {detailRes?.data?.timeline && detailRes.data.timeline.length > 0 && (
                <div>
                  <h3 className="mb-2 text-[11.5px] font-semibold uppercase tracking-wide text-text-secondary">
                    Recent Activity
                  </h3>
                  <ul className="space-y-2 border-l border-border pl-3 text-[12px]">
                    {detailRes.data.timeline.slice(-4).reverse().map((ev, idx) => (
                      <li key={idx}>
                        <div className="font-medium text-text-primary">{ev.action}</div>
                        <div className="text-[11px] text-text-secondary">{ev.actorName} · {formatDateTime(ev.createdAt)}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>

            <div className="border-t border-border bg-surface p-3">
              <Link to={`/officer/complaints/${selectedIssue._id}`}>
                <Button className="w-full" size="sm">
                  View Full Details & Actions
                  <ExternalLink className="h-3.5 w-3.5" />
                </Button>
              </Link>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
