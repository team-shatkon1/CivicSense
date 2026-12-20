import { useState } from 'react';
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
import { ShieldCheck } from 'lucide-react';
import { CATEGORY_LABELS, ISSUE_CATEGORIES } from '@civicsense/shared';
import { api } from '@/services/api';
import { BeforeAfterSlider } from '@/components/ui/BeforeAfterSlider';
import { DemoBadge, MetricTile, PageHeader, Select, Skeleton } from '@/components/ui/primitives';
import { formatCategory } from '@/utils/format';

export function TransparencyPage() {
  const [wardId, setWardId] = useState('all');
  const [category, setCategory] = useState('all');
  const [days, setDays] = useState('90');

  const { data: wardsRes } = useQuery({
    queryKey: ['wards'],
    queryFn: () => api.get<Array<{ _id: string; name: string }>>('/wards'),
  });

  const params = new URLSearchParams({ days });
  if (wardId !== 'all') params.set('wardId', wardId);
  if (category !== 'all') params.set('category', category);

  const { data: overviewRes, isLoading } = useQuery({
    queryKey: ['analytics', 'transparency', wardId, category, days],
    queryFn: () => api.get<Record<string, unknown>>(`/analytics/overview?${params.toString()}`),
  });

  const data = overviewRes?.data as {
    summary: {
      totalIssues: number;
      resolvedIssues: number;
      resolutionRate: number;
      medianResolutionHours: number | null;
      cityWardHealthAverage: number;
    };
    byCategory: Array<{ label: string; count: number; active: number }>;
    trends: Array<{ date: string; reported: number; resolved: number }>;
    departmentPerformance: Array<{ shortName: string; total: number; resolved: number; resolutionRate: number; overdue: number }>;
    wardHealth: { wards: Array<{ wardId: string; rank: number; name: string; healthScore: number; totalIssues: number; resolvedIssues: number; criticalActive: number; recommendation: string }> };
    beforeAfterShowcases: Array<{ evidenceId: string; beforeImageUrl: string; afterImageUrl: string; workNotes: string; issue: { complaintId: string; title: string; wardName?: string; category: string } }>;
    metaNote: string;
  } | undefined;

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6">
      <PageHeader
        eyebrow="Public Accountability"
        title="Pune Public Transparency Dashboard"
        description="Open, privacy-safe infrastructure performance data. No citizen personal details or exact residential coordinates are published."
        actions={
          <>
            <Select value={wardId} onChange={(e) => setWardId(e.target.value)} className="w-36">
              <option value="all">All Wards</option>
              {(wardsRes?.data ?? []).map((w) => (
                <option key={w._id} value={w._id}>{w.name}</option>
              ))}
            </Select>
            <Select value={category} onChange={(e) => setCategory(e.target.value)} className="w-40">
              <option value="all">All Categories</option>
              {ISSUE_CATEGORIES.map((c) => (
                <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
              ))}
            </Select>
            <Select value={days} onChange={(e) => setDays(e.target.value)} className="w-32">
              <option value="30">Last 30 days</option>
              <option value="90">Last 90 days</option>
            </Select>
            <DemoBadge label="Demo Data" />
          </>
        }
      />

      {isLoading || !data ? (
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
          {[1, 2, 3, 4].map((k) => <Skeleton key={k} className="h-24" />)}
        </div>
      ) : (
        <div className="space-y-6">
          <div className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-lg border border-border sm:grid-cols-5 sm:divide-x sm:divide-y-0">
            <MetricTile label="Total Reported" value={data.summary.totalIssues} accent="neutral" />
            <MetricTile label="Verified Resolved" value={data.summary.resolvedIssues} accent="brand" />
            <MetricTile label="Resolution Rate" value={`${data.summary.resolutionRate}%`} accent="brand" />
            <MetricTile
              label="Median Turnaround"
              value={data.summary.medianResolutionHours != null ? `${data.summary.medianResolutionHours}h` : '—'}
              accent="blue"
            />
            <MetricTile label="Ward Health Avg" value={`${data.summary.cityWardHealthAverage}/100`} accent="brand" />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            <div className="rounded-lg border border-border bg-surface p-4">
              <h2 className="text-[15px] font-semibold text-text-primary">Reported vs Resolved Trend</h2>
              <p className="mb-3 text-[12px] text-text-secondary">Are municipal teams closing complaints faster than they arrive?</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.trends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" />
                    <XAxis dataKey="date" tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} />
                    <Tooltip contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11.5, paddingTop: 6 }} />
                    <Line type="monotone" dataKey="reported" name="Reported" stroke="#EA580C" strokeWidth={2.2} dot={{ r: 2.5 }} />
                    <Line type="monotone" dataKey="resolved" name="Resolved" stroke="#0F766E" strokeWidth={2.2} dot={{ r: 2.5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="rounded-lg border border-border bg-surface p-4">
              <h2 className="text-[15px] font-semibold text-text-primary">Department Resolution Performance</h2>
              <p className="mb-3 text-[12px] text-text-secondary">Completed vs total assigned complaints by municipal department.</p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.departmentPerformance}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" strokeOpacity={0.55} vertical={false} />
                    <XAxis dataKey="shortName" tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12 }} />
                    <Legend wrapperStyle={{ fontSize: 11.5, paddingTop: 6 }} formatter={(v) => <span className="text-text-primary">{v}</span>} />
                    <Bar dataKey="total" name="Total Assigned" fill="#CBD5E1" maxBarSize={28} radius={[3, 3, 0, 0]} />
                    <Bar dataKey="resolved" name="Verified Resolved" fill="#0F766E" maxBarSize={28} radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface p-4">
            <h2 className="text-[15px] font-semibold text-text-primary">Issue Volume by Category</h2>
            <p className="mb-3 text-[12px] text-text-secondary">Active backlog compared against 90-day reported total per category.</p>
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.byCategory.slice(0, 8)} layout="vertical" margin={{ left: 20, right: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--color-border)" strokeOpacity={0.55} horizontal={false} />
                  <XAxis type="number" tick={{ fontSize: 11, fill: 'var(--color-text-secondary)' }} axisLine={false} tickLine={false} />
                  <YAxis dataKey="label" type="category" width={136} interval={0} tick={{ fontSize: 11.5, fill: 'var(--color-text-primary)' }} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={{ background: 'var(--color-surface)', border: '1px solid var(--color-border)', borderRadius: 8, fontSize: 12 }} />
                  <Legend wrapperStyle={{ fontSize: 11.5, paddingTop: 4 }} formatter={(v) => <span className="text-text-primary">{v}</span>} />
                  <Bar dataKey="count" name="Total (90d)" fill="#0F766E" barSize={10} radius={[0, 3, 3, 0]} />
                  <Bar dataKey="active" name="Currently Active" fill="#EA580C" barSize={10} radius={[0, 3, 3, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-surface">
            <div className="border-b border-border px-4 py-3">
              <h2 className="text-[15px] font-semibold text-text-primary">Ward Health Score Ranking</h2>
              <p className="text-[12px] text-text-secondary">Weighted: Resolution 25% · SLA 20% · Recurrence 20% · Critical burden 15% · Satisfaction 10% · Preventive 10%</p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-[13px]">
                <thead className="bg-surface-muted/70 text-[11.5px] uppercase text-text-secondary">
                  <tr>
                    <th className="px-4 py-2">Rank</th>
                    <th className="px-4 py-2">Ward</th>
                    <th className="px-4 py-2 text-right">Health Score</th>
                    <th className="px-4 py-2 text-right">Resolved / Total</th>
                    <th className="px-4 py-2 text-right">Critical Active</th>
                    <th className="px-4 py-2">Recommended Focus</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {data.wardHealth.wards.map((w) => (
                    <tr key={w.wardId} className="hover:bg-surface-muted/40">
                      <td className="mono-id px-4 py-2.5 text-text-secondary">#{w.rank}</td>
                      <td className="px-4 py-2.5 font-medium text-text-primary">{w.name}</td>
                      <td className="mono-id px-4 py-2.5 text-right font-semibold text-brand">{w.healthScore}/100</td>
                      <td className="tabular-nums px-4 py-2.5 text-right text-text-secondary">{w.resolvedIssues} / {w.totalIssues}</td>
                      <td className="tabular-nums px-4 py-2.5 text-right">{w.criticalActive}</td>
                      <td className="px-4 py-2.5 text-[12px] text-text-secondary">{w.recommendation}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {data.beforeAfterShowcases.length > 0 && (
            <div>
              <h2 className="mb-3 flex items-center gap-2 font-heading text-[20px] font-bold text-text-primary">
                <ShieldCheck className="h-5 w-5 text-brand" />
                Verified Before & After Evidence
              </h2>
              <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                {data.beforeAfterShowcases.slice(0, 2).map((item) => (
                  <div key={item.evidenceId} className="overflow-hidden rounded-lg border border-border bg-surface">
                    <BeforeAfterSlider beforeUrl={item.beforeImageUrl} afterUrl={item.afterImageUrl} />
                    <div className="p-3.5">
                      <div className="flex items-center justify-between text-[12px]">
                        <span className="mono-id font-semibold text-brand">{item.issue.complaintId}</span>
                        <span className="text-text-secondary">{item.issue.wardName} · {formatCategory(item.issue.category)}</span>
                      </div>
                      <p className="mt-1 font-medium text-text-primary">{item.issue.title}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="text-[12px] text-text-secondary">{data.metaNote}</p>
        </div>
      )}
    </div>
  );
}
