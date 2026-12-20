import { useState, useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Save } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { TransparencyPage } from '@/pages/public/TransparencyPage';
import { Button, DemoBadge, Input, MetricTile, PageHeader, Select, Skeleton } from '@/components/ui/primitives';
import { formatDateTime } from '@/utils/format';

export function AdminDashboardPage() {
  const { data: overviewRes, isLoading } = useQuery({
    queryKey: ['analytics', 'admin'],
    queryFn: () => api.get<{
      summary: { totalIssues: number; activeIssues: number; criticalIssues: number; overdueIssues: number; resolvedIssues: number; cityWardHealthAverage: number };
      wardHealth: { wards: Array<{ wardId: string; rank: number; name: string; healthScore: number; totalIssues: number; overdueCount: number }> };
    }>('/analytics/overview?days=90'),
  });
  const { data: logsRes } = useQuery({
    queryKey: ['admin-audit-logs'],
    queryFn: () => api.get<Array<{ _id: string; action: string; actorRole: string; actorEmail?: string; createdAt: string }>>('/admin/audit-logs?limit=10'),
  });

  if (isLoading || !overviewRes?.data) return <Skeleton className="h-80" />;
  const { summary, wardHealth } = overviewRes.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="City Governance"
        title="City Administrator Overview"
        description="City-wide SLA monitoring, ward rankings, configurable scoring rules, and security audit trail."
        actions={<DemoBadge label="Pune Config" />}
      />

      <div className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-lg border border-border sm:grid-cols-5 sm:divide-x sm:divide-y-0">
        <MetricTile label="Total Tracked" value={summary.totalIssues} accent="neutral" />
        <MetricTile label="Active" value={summary.activeIssues} accent="blue" />
        <MetricTile label="Critical" value={summary.criticalIssues} accent="critical" />
        <MetricTile label="SLA Overdue" value={summary.overdueIssues} accent="high" />
        <MetricTile label="City Health" value={`${summary.cityWardHealthAverage}/100`} accent="brand" />
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-surface">
          <div className="border-b border-border px-4 py-3 font-semibold text-text-primary">Lowest Health Wards</div>
          <div className="divide-y divide-border">
            {[...wardHealth.wards].sort((a, b) => a.healthScore - b.healthScore).slice(0, 5).map((w) => (
              <div key={w.wardId} className="flex items-center justify-between px-4 py-3 text-[13px]">
                <span className="font-medium text-text-primary">{w.name}</span>
                <span className="mono-id text-text-secondary">{w.overdueCount} overdue · <strong className="text-brand">{w.healthScore}/100</strong></span>
              </div>
            ))}
          </div>
        </div>
        <div className="rounded-lg border border-border bg-surface">
          <div className="border-b border-border px-4 py-3 font-semibold text-text-primary">Recent Audit Events</div>
          <div className="divide-y divide-border">
            {(logsRes?.data ?? []).slice(0, 6).map((l) => (
              <div key={l._id} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[12.5px]">
                <div>
                  <div className="mono-id font-medium text-text-primary">{l.action}</div>
                  <div className="text-[11px] text-text-secondary">{l.actorEmail || l.actorRole}</div>
                </div>
                <span className="mono-id text-[11px] text-text-secondary">{formatDateTime(l.createdAt)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminWardsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['wards'],
    queryFn: () => api.get<Array<{ _id: string; code: string; name: string; zone: string; populationEstimate: number; drainageVulnerability: number; monsoonRiskLevel: string; health?: { healthScore: number; activeIssues: number } }>>('/wards'),
  });
  return (
    <div className="space-y-4">
      <PageHeader title="Wards & Health Scores" description="Demonstration Pune wards with drainage vulnerability and approximate population metadata." />
      {isLoading ? <Skeleton className="h-64" /> : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-surface-muted/70 text-[11.5px] uppercase text-text-secondary">
              <tr>
                <th className="px-4 py-2.5">Code</th>
                <th className="px-4 py-2.5">Ward</th>
                <th className="px-4 py-2.5">Zone</th>
                <th className="px-4 py-2.5 text-right">Est. Pop.</th>
                <th className="px-4 py-2.5 text-right">Drainage Vuln.</th>
                <th className="px-4 py-2.5">Monsoon Risk</th>
                <th className="px-4 py-2.5 text-right">Health Score</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(data?.data ?? []).map((w) => (
                <tr key={w._id} className="hover:bg-surface-muted/40">
                  <td className="mono-id px-4 py-2.5 text-[11.5px] text-brand">{w.code}</td>
                  <td className="px-4 py-2.5 font-medium">{w.name}</td>
                  <td className="px-4 py-2.5 text-text-secondary">{w.zone}</td>
                  <td className="tabular-nums px-4 py-2.5 text-right">{w.populationEstimate?.toLocaleString() ?? '—'}</td>
                  <td className="mono-id px-4 py-2.5 text-right">{w.drainageVulnerability}/100</td>
                  <td className="px-4 py-2.5 capitalize">{w.monsoonRiskLevel}</td>
                  <td className="mono-id px-4 py-2.5 text-right font-semibold text-brand">{w.health?.healthScore ?? '—'}/100</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function AdminDepartmentsPage() {
  const { data } = useQuery({
    queryKey: ['departments'],
    queryFn: () => api.get<Array<{ _id: string; code: string; name: string; description: string; stats: { total: number; active: number; resolved: number; overdue: number; workerCount: number } }>>('/departments'),
  });
  return (
    <div className="space-y-4">
      <PageHeader title="Municipal Departments" description="Routing departments, active workforce counts, and SLA backlog." />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {(data?.data ?? []).map((d) => (
          <div key={d._id} className="rounded-xl border border-border bg-surface p-4">
            <div className="flex items-center justify-between">
              <span className="mono-id text-[11.5px] font-semibold text-brand">{d.code}</span>
              <span className="text-[12px] text-text-secondary">{d.stats.workerCount} workers</span>
            </div>
            <h2 className="mt-1 text-[16px] font-bold text-text-primary">{d.name}</h2>
            <p className="mt-0.5 text-[12.5px] text-text-secondary">{d.description}</p>
            <div className="mt-3 grid grid-cols-4 gap-2 border-t border-border pt-3 text-center text-[12px]">
              <div><div className="text-text-secondary">Total</div><div className="font-bold">{d.stats.total}</div></div>
              <div><div className="text-text-secondary">Active</div><div className="font-bold">{d.stats.active}</div></div>
              <div><div className="text-text-secondary">Resolved</div><div className="font-bold text-brand">{d.stats.resolved}</div></div>
              <div><div className="text-text-secondary">Overdue</div><div className="font-bold text-[#DC2626]">{d.stats.overdue}</div></div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

export function AdminUsersPage() {
  const qc = useQueryClient();
  const [roleFilter, setRoleFilter] = useState('all');
  const { data } = useQuery({
    queryKey: ['admin-users', roleFilter],
    queryFn: () => api.get<Array<{ _id: string; name: string; email: string; role: string; isActive: boolean; isDemo: boolean }>>(`/admin/users?role=${roleFilter}`),
  });

  const updateRole = async (id: string, role: string) => {
    try {
      await api.patch(`/admin/users/${id}`, { role });
      toast.success('Role updated and audited.');
      qc.invalidateQueries({ queryKey: ['admin-users'] });
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        title="Users & Staff Accounts"
        actions={
          <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} className="w-36">
            <option value="all">All Roles</option>
            <option value="admin">Admin</option>
            <option value="officer">Officer</option>
            <option value="worker">Worker</option>
            <option value="citizen">Citizen</option>
          </Select>
        }
      />
      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full text-left text-[13px]">
          <thead className="border-b border-border bg-surface-muted/70 text-[11.5px] uppercase text-text-secondary">
            <tr>
              <th className="px-4 py-2.5">Name</th>
              <th className="px-4 py-2.5">Email</th>
              <th className="px-4 py-2.5">Type</th>
              <th className="px-4 py-2.5">Role</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(data?.data ?? []).map((u) => (
              <tr key={u._id} className="hover:bg-surface-muted/40">
                <td className="px-4 py-2.5 font-medium">{u.name}</td>
                <td className="mono-id px-4 py-2.5 text-[12px] text-text-secondary">{u.email}</td>
                <td className="px-4 py-2.5 text-[12px]">{u.isDemo ? 'Demo' : 'Standard'}</td>
                <td className="px-4 py-2.5">
                  <Select value={u.role} onChange={(e) => updateRole(u._id, e.target.value)} className="h-8 w-32 text-[12px]">
                    <option value="citizen">Citizen</option>
                    <option value="worker">Worker</option>
                    <option value="officer">Officer</option>
                    <option value="admin">Admin</option>
                  </Select>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminAnalyticsPage() {
  return <TransparencyPage />;
}

export function AdminAuditLogsPage() {
  const { data } = useQuery({
    queryKey: ['admin-audit-logs-full'],
    queryFn: () => api.get<Array<{ _id: string; action: string; resourceType: string; actorEmail?: string; actorRole: string; createdAt: string; details?: Record<string, unknown> }>>('/admin/audit-logs?limit=100'),
  });
  return (
    <div className="space-y-4">
      <PageHeader title="Audit Logs" description="Immutable security and operational override log." />
      <div className="overflow-x-auto rounded-lg border border-border bg-surface">
        <table className="w-full text-left text-[12.5px]">
          <thead className="border-b border-border bg-surface-muted/70 text-[11px] uppercase text-text-secondary">
            <tr>
              <th className="px-4 py-2.5">Timestamp</th>
              <th className="px-4 py-2.5">Action</th>
              <th className="px-4 py-2.5">Actor</th>
              <th className="px-4 py-2.5">Resource</th>
              <th className="px-4 py-2.5">Details</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {(data?.data ?? []).map((l) => (
              <tr key={l._id}>
                <td className="mono-id whitespace-nowrap px-4 py-2 text-text-secondary">{formatDateTime(l.createdAt)}</td>
                <td className="mono-id px-4 py-2 font-semibold text-brand">{l.action}</td>
                <td className="px-4 py-2">{l.actorEmail || l.actorRole}</td>
                <td className="px-4 py-2 capitalize text-text-secondary">{l.resourceType}</td>
                <td className="max-w-xs truncate px-4 py-2 font-mono text-[11px] text-text-secondary">{l.details ? JSON.stringify(l.details) : '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function AdminSettingsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['admin-settings'],
    queryFn: () =>
      api.get<{
        demoMode: boolean;
        settings: {
          cityConfig: { cityName: string; state: string };
          duplicateRadiusMeters: number;
          safetyOverrideEnabled: boolean;
          safetyOverrideFloor: number;
          slaTargetsHours: { critical: number; high: number; medium: number; low: number };
        };
      }>('/admin/settings'),
  });

  const [cityName, setCityName] = useState('Pune');
  const [dupRadius, setDupRadius] = useState(50);
  const [safetyFloor, setSafetyFloor] = useState(84);
  const [safetyEnabled, setSafetyEnabled] = useState(true);
  const [slaCritical, setSlaCritical] = useState(6);
  const [slaHigh, setSlaHigh] = useState(24);
  const [slaMedium, setSlaMedium] = useState(72);
  const [slaLow, setSlaLow] = useState(168);

  useEffect(() => {
    const s = data?.data?.settings;
    if (!s) return;
    setCityName(s.cityConfig?.cityName ?? 'Pune');
    setDupRadius(s.duplicateRadiusMeters ?? 50);
    setSafetyFloor(s.safetyOverrideFloor ?? 84);
    setSafetyEnabled(Boolean(s.safetyOverrideEnabled));
    setSlaCritical(s.slaTargetsHours?.critical ?? 6);
    setSlaHigh(s.slaTargetsHours?.high ?? 24);
    setSlaMedium(s.slaTargetsHours?.medium ?? 72);
    setSlaLow(s.slaTargetsHours?.low ?? 168);
  }, [data]);

  const saveMut = useMutation({
    mutationFn: () =>
      api.patch('/admin/settings', {
        cityConfig: { ...(data?.data?.settings?.cityConfig ?? {}), cityName },
        duplicateRadiusMeters: Number(dupRadius),
        safetyOverrideEnabled: safetyEnabled,
        safetyOverrideFloor: Number(safetyFloor),
        slaTargetsHours: {
          critical: Number(slaCritical),
          high: Number(slaHigh),
          medium: Number(slaMedium),
          low: Number(slaLow),
        },
      }),
    onSuccess: () => {
      toast.success('System scoring and city settings updated.');
      qc.invalidateQueries({ queryKey: ['admin-settings'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const resetMut = useMutation({
    mutationFn: () => api.post('/admin/demo/reset'),
    onSuccess: () => {
      toast.success('Pune demonstration dataset reset cleanly.');
      qc.invalidateQueries();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <PageHeader title="Scoring Rules & City Settings" description="Configure multi-city defaults, duplicate radius, safety overrides, and prototype SLA targets." />

      <div className="space-y-4 rounded-xl border border-border bg-surface p-5">
        <div>
          <label className="mb-1 block text-[12.5px] font-medium">Active City Name</label>
          <Input value={cityName} onChange={(e) => setCityName(e.target.value)} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block text-[12.5px] font-medium">Duplicate Radius (meters)</label>
            <Input type="number" min={10} max={500} value={dupRadius} onChange={(e) => setDupRadius(Number(e.target.value))} />
          </div>
          <div>
            <label className="mb-1 block text-[12.5px] font-medium">Safety Override Score Floor</label>
            <Input type="number" min={70} max={98} value={safetyFloor} onChange={(e) => setSafetyFloor(Number(e.target.value))} />
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-[13px]">
          <input type="checkbox" checked={safetyEnabled} onChange={(e) => setSafetyEnabled(e.target.checked)} />
          <span>Enable automatic safety overrides for open manholes and electrical hazards</span>
        </label>

        <div className="border-t border-border pt-4">
          <div className="mb-2 text-[13px] font-semibold">Prototype SLA Targets (hours)</div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div><label className="text-[11.5px] text-text-secondary">Critical</label><Input type="number" value={slaCritical} onChange={(e) => setSlaCritical(Number(e.target.value))} /></div>
            <div><label className="text-[11.5px] text-text-secondary">High</label><Input type="number" value={slaHigh} onChange={(e) => setSlaHigh(Number(e.target.value))} /></div>
            <div><label className="text-[11.5px] text-text-secondary">Medium</label><Input type="number" value={slaMedium} onChange={(e) => setSlaMedium(Number(e.target.value))} /></div>
            <div><label className="text-[11.5px] text-text-secondary">Low</label><Input type="number" value={slaLow} onChange={(e) => setSlaLow(Number(e.target.value))} /></div>
          </div>
        </div>

        <Button loading={saveMut.isPending} onClick={() => saveMut.mutate()}>
          <Save className="h-4 w-4" /> Save Configuration
        </Button>
      </div>

      {data?.data?.demoMode && (
        <div className="rounded-xl border border-amber-300 bg-amber-50/70 p-5 dark:border-amber-800 dark:bg-amber-950/30">
          <h2 className="text-[15px] font-bold text-text-primary">Demo Environment Reset</h2>
          <p className="mt-1 text-[12.5px] text-text-secondary">
            Restores all 191 seeded Pune complaints, Signature Demo Stories 1 & 2, verification queue items, wards, and departments. Disabled outside demo mode.
          </p>
          <Button variant="secondary" size="sm" className="mt-3" loading={resetMut.isPending} onClick={() => resetMut.mutate()}>
            <RotateCcw className="h-3.5 w-3.5" /> Reset Demo Dataset
          </Button>
        </div>
      )}
    </div>
  );
}
