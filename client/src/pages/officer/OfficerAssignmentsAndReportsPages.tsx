import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Download, Printer } from 'lucide-react';
import { api } from '@/services/api';
import { Button, MetricTile, PageHeader, PriorityBadge, Skeleton, StatusBadge } from '@/components/ui/primitives';
import { formatDateTime, formatSlaRemaining } from '@/utils/format';
import type { IssueStatus, PriorityLevel } from '@civicsense/shared';

export function OfficerAssignmentsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['assignments'],
    queryFn: () =>
      api.get<Array<{
        _id: string;
        status: string;
        dueAt?: string;
        note?: string;
        issueId?: { _id: string; complaintId: string; title: string; status: IssueStatus; priorityLevel: PriorityLevel; priorityScore: number; wardName?: string };
        departmentId?: { shortName: string };
        workerId?: { name: string };
      }>>('/assignments'),
  });

  return (
    <div className="space-y-4">
      <PageHeader title="Field Assignments" description="Active dispatches linking municipal departments and field workers to complaints." />
      {isLoading ? (
        <Skeleton className="h-80" />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-surface">
          <table className="w-full text-left text-[13px]">
            <thead className="border-b border-border bg-surface-muted/70 text-[11.5px] uppercase text-text-secondary">
              <tr>
                <th className="px-4 py-2.5">Complaint</th>
                <th className="px-4 py-2.5">Worker</th>
                <th className="px-4 py-2.5">Department</th>
                <th className="px-4 py-2.5">Priority</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5">SLA Due</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {(data?.data ?? []).map((a) => {
                const sla = formatSlaRemaining(a.dueAt, a.status === 'completed');
                return (
                  <tr key={a._id} className="hover:bg-surface-muted/40">
                    <td className="px-4 py-2.5">
                      {a.issueId ? (
                        <Link to={`/officer/complaints/${a.issueId._id}`} className="hover:text-brand">
                          <span className="mono-id mr-2 text-[11.5px] font-semibold text-brand">{a.issueId.complaintId}</span>
                          <span className="font-medium text-text-primary">{a.issueId.title}</span>
                        </Link>
                      ) : '—'}
                    </td>
                    <td className="px-4 py-2.5">{a.workerId?.name ?? 'Unassigned'}</td>
                    <td className="px-4 py-2.5 text-text-secondary">{a.departmentId?.shortName}</td>
                    <td className="px-4 py-2.5">{a.issueId && <PriorityBadge level={a.issueId.priorityLevel} score={a.issueId.priorityScore} showScore />}</td>
                    <td className="px-4 py-2.5">{a.issueId && <StatusBadge status={a.issueId.status} />}</td>
                    <td className={`px-4 py-2.5 text-[12px] ${sla.breached ? 'font-semibold text-[#DC2626]' : 'text-text-secondary'}`}>{sla.label}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function OfficerReportsPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['reports', 'summary'],
    queryFn: () =>
      api.get<{
        generatedAt: string;
        city: string;
        activeIssues: number;
        criticalIssues: number;
        activeFieldWorkers: number;
        cityAverageHealth: number;
        wards: Array<{ rank: number; name: string; healthScore: number; activeIssues: number; resolvedIssues: number; overdueCount: number }>;
        monsoonSummary: { newCriticalCount: number; affectedCorridors: Array<{ corridorName: string; issueCount: number }> };
        disclaimer: string;
      }>('/reports/summary'),
  });

  if (isLoading || !data?.data) return <Skeleton className="h-96" />;
  const r = data.data;

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Executive Briefing"
        title={`${r.city} Infrastructure Report`}
        description={`Generated ${formatDateTime(r.generatedAt)} · ${r.disclaimer}`}
        actions={
          <div className="flex gap-2 no-print">
            <a
              href="/api/v1/issues/export/csv?limit=500"
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-border bg-surface px-3 text-[12.5px] font-medium hover:bg-surface-muted"
            >
              <Download className="h-3.5 w-3.5" /> CSV Export
            </a>
            <Button size="sm" onClick={() => window.print()}>
              <Printer className="h-3.5 w-3.5" /> Print / Save PDF
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-lg border border-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <MetricTile label="Active Issues" value={r.activeIssues} accent="neutral" />
        <MetricTile label="Critical Queue" value={r.criticalIssues} accent="critical" />
        <MetricTile label="Field Workers Active" value={r.activeFieldWorkers} accent="blue" />
        <MetricTile label="City Health Score" value={`${r.cityAverageHealth}/100`} accent="brand" />
      </div>

      <div className="rounded-lg border border-border bg-surface">
        <div className="border-b border-border px-4 py-3 font-semibold text-text-primary">Ward Performance Summary</div>
        <table className="w-full text-left text-[13px]">
          <thead className="bg-surface-muted/70 text-[11.5px] uppercase text-text-secondary">
            <tr>
              <th className="px-4 py-2">Rank</th>
              <th className="px-4 py-2">Ward</th>
              <th className="px-4 py-2 text-right">Health Score</th>
              <th className="px-4 py-2 text-right">Active</th>
              <th className="px-4 py-2 text-right">Resolved</th>
              <th className="px-4 py-2 text-right">Overdue</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {r.wards.map((w) => (
              <tr key={w.name}>
                <td className="mono-id px-4 py-2">#{w.rank}</td>
                <td className="px-4 py-2 font-medium">{w.name}</td>
                <td className="mono-id px-4 py-2 text-right font-semibold text-brand">{w.healthScore}/100</td>
                <td className="tabular-nums px-4 py-2 text-right">{w.activeIssues}</td>
                <td className="tabular-nums px-4 py-2 text-right">{w.resolvedIssues}</td>
                <td className="tabular-nums px-4 py-2 text-right">{w.overdueCount}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="rounded-lg border border-border bg-surface p-4 text-[13px]">
        <div className="font-semibold text-text-primary">Monsoon Readiness Snapshot (Heavy Rainfall Sim)</div>
        <p className="mt-1 text-text-secondary">
          +{r.monsoonSummary.newCriticalCount} active complaints would cross Critical threshold during heavy rainfall.
          Corridors flagged: {r.monsoonSummary.affectedCorridors.map((c) => `${c.corridorName} (${c.issueCount})`).join(', ') || 'None'}.
        </p>
      </div>
    </div>
  );
}
