import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, ClipboardCheck, CloudRain, Sparkles } from 'lucide-react';
import { api } from '@/services/api';
import { CivicMap, type MapIssueItem } from '@/components/maps/CivicMap';
import { Button, MetricTile, PageHeader, PriorityBadge, Skeleton, StatusBadge } from '@/components/ui/primitives';
import { formatCategory } from '@/utils/format';

export function OfficerDashboardPage() {
  const navigate = useNavigate();

  const { data: overviewRes, isLoading } = useQuery({
    queryKey: ['analytics', 'overview', 'officer'],
    queryFn: () => api.get<Record<string, unknown>>('/analytics/overview?days=90'),
  });
  const { data: queueRes } = useQuery({
    queryKey: ['issues', 'priority-queue-top'],
    queryFn: () => api.get<MapIssueItem[]>('/issues?limit=12&sort=priority'),
  });

  const data = overviewRes?.data as {
    summary: {
      activeIssues: number;
      criticalIssues: number;
      overdueIssues: number;
      resolvedToday: number;
      medianResolutionHours: number | null;
      cityWardHealthAverage: number;
      awaitingVerification: number;
    };
    trends: Array<{ date: string; reported: number; resolved: number }>;
    departmentPerformance: Array<{ shortName: string; total: number; resolved: number; overdue: number }>;
    byCategory: Array<{ label: string; count: number; active: number }>;
    wardHealth: { wards: Array<{ wardId: string; name: string; healthScore: number; criticalActive: number; overdueCount: number }> };
  } | undefined;

  const topQueue = queueRes?.data ?? [];

  if (isLoading || !data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-12 w-72" />
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-6">
          {[1, 2, 3, 4, 5, 6].map((i) => <Skeleton key={i} className="h-24" />)}
        </div>
        <Skeleton className="h-80" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Municipal Operations"
        title="Officer Operational Dashboard"
        description="Click any metric tile or queue row to drill into filtered complaint queues."
        actions={
          <>
            <Link to="/officer/monsoon">
              <Button size="sm" variant="secondary"><CloudRain className="h-3.5 w-3.5" /> Monsoon Mode</Button>
            </Link>
            <Link to="/officer/copilot">
              <Button size="sm" variant="secondary"><Sparkles className="h-3.5 w-3.5" /> AI Copilot</Button>
            </Link>
            <Link to="/officer/command-center">
              <Button size="sm">Open Command Center</Button>
            </Link>
          </>
        }
      />

      {/* Top Operational KPIs */}
      <div className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-lg border border-border sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
        <MetricTile
          label="Active Complaints"
          value={data.summary.activeIssues}
          sublabel="Click to view queue"
          accent="neutral"
          onClick={() => navigate('/officer/complaints')}
        />
        <MetricTile
          label="Critical Issues"
          value={data.summary.criticalIssues}
          sublabel="Score 80+ / Override"
          accent="critical"
          onClick={() => navigate('/officer/complaints?priority=critical')}
        />
        <MetricTile
          label="Overdue (SLA)"
          value={data.summary.overdueIssues}
          sublabel="Prototype SLA targets"
          accent="high"
          onClick={() => navigate('/officer/complaints?overdue=true')}
        />
        <MetricTile
          label="Awaiting Verification"
          value={data.summary.awaitingVerification}
          sublabel="Human review needed"
          accent="blue"
          onClick={() => navigate('/officer/verification')}
        />
        <MetricTile
          label="Median Resolution"
          value={data.summary.medianResolutionHours != null ? `${data.summary.medianResolutionHours}h` : '—'}
          sublabel="90-day rolling"
          accent="brand"
        />
        <MetricTile
          label="Ward Health Avg"
          value={`${data.summary.cityWardHealthAverage}/100`}
          sublabel={`${data.summary.resolvedToday} resolved today`}
          accent="brand"
          onClick={() => navigate('/officer/reports')}
        />
      </div>

      {/* Map Preview + Priority Action Queue */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="overflow-hidden rounded-lg border border-border bg-surface lg:col-span-7">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <h2 className="text-[14.5px] font-semibold text-text-primary">City Priority Map</h2>
            <Link to="/officer/command-center" className="text-[12px] font-medium text-brand hover:underline">Full Command Center →</Link>
          </div>
          <CivicMap issues={topQueue} height="340px" showCorridors showAssets showControls={false} />
        </div>

        <div className="flex flex-col rounded-lg border border-border bg-surface lg:col-span-5">
          <div className="flex items-center justify-between border-b border-border px-4 py-2.5">
            <h2 className="text-[14.5px] font-semibold text-text-primary">Priority Action Queue</h2>
            <Link to="/officer/verification" className="inline-flex items-center gap-1 text-[12px] font-medium text-brand hover:underline">
              <ClipboardCheck className="h-3.5 w-3.5" /> {data.summary.awaitingVerification} to verify
            </Link>
          </div>
          <div className="divide-y divide-border overflow-y-auto" style={{ maxHeight: 340 }}>
            {topQueue.slice(0, 7).map((issue) => (
              <Link
                key={issue._id}
                to={`/officer/complaints/${issue._id}`}
                className="flex items-center justify-between gap-2 px-4 py-2.5 hover:bg-surface-muted/50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <span className="mono-id text-[10.5px] font-semibold text-brand">{issue.complaintId}</span>
                    <PriorityBadge level={issue.priorityLevel} score={issue.priorityScore} showScore />
                  </div>
                  <p className="mt-0.5 truncate text-[13px] font-medium text-text-primary">{issue.title}</p>
                  <p className="text-[11.5px] text-text-secondary">{issue.wardName} · {formatCategory(issue.category)}</p>
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <StatusBadge status={issue.status} />
                  <ArrowRight className="h-3.5 w-3.5 text-text-secondary" />
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>

      {/* Analytics Charts */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-lg border border-border bg-surface p-4">
          <h2 className="text-[14.5px] font-semibold text-text-primary">Incoming vs Resolved Trend</h2>
          <p className="mb-3 text-[12px] text-text-secondary">Is resolution pace keeping up with incoming citizen reports?</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.trends}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" strokeOpacity={0.55} vertical={false} />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11.5, paddingTop: 6 }} />
                <Line type="monotone" dataKey="reported" name="Reported" stroke="#EA580C" strokeWidth={2.2} dot={{ r: 2 }} />
                <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#0F766E" strokeWidth={2.2} dot={{ r: 2 }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-surface p-4">
          <h2 className="text-[14.5px] font-semibold text-text-primary">Department SLA Overload</h2>
          <p className="mb-3 text-[12px] text-text-secondary">Which department has the most overdue complaints right now?</p>
          <div className="h-60">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.departmentPerformance}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" strokeOpacity={0.55} vertical={false} />
                <XAxis dataKey="shortName" tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12 }} />
                <Legend wrapperStyle={{ fontSize: 11.5, paddingTop: 6 }} />
                <Bar dataKey="resolved" name="Resolved" fill="#0F766E" maxBarSize={28} radius={[3, 3, 0, 0]} />
                <Bar dataKey="overdue" name="Overdue (SLA)" fill="#DC2626" maxBarSize={28} radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </div>
  );
}
