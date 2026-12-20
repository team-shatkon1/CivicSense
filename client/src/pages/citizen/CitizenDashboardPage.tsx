import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Bell, CheckCircle2, MapPin, Plus, ThumbsUp, ArrowRight } from 'lucide-react';
import { useAuth } from '@/hooks/useAuth';
import { api } from '@/services/api';
import { CivicMap, type MapIssueItem } from '@/components/maps/CivicMap';
import { Button, MetricTile, PriorityBadge, Skeleton, StatusBadge } from '@/components/ui/primitives';
import { formatCategory, formatRelative } from '@/utils/format';

export function CitizenDashboardPage() {
  const { t } = useTranslation();
  const { user } = useAuth();

  const { data: myRes, isLoading } = useQuery({
    queryKey: ['issues', 'mine'],
    queryFn: () => api.get<MapIssueItem[]>('/issues?mine=true&limit=20&sort=newest'),
  });
  const { data: nearbyRes } = useQuery({
    queryKey: ['issues', 'nearby-citizen'],
    queryFn: () => api.get<MapIssueItem[]>('/issues/nearby?lng=73.8586&lat=18.4581&radius=4500'),
  });
  const { data: notifRes } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<Array<{ _id: string; title: string; message: string; createdAt: string; isRead: boolean }>>('/notifications'),
  });

  const myIssues = myRes?.data ?? [];
  const activeMine = myIssues.filter((i) => !['resolved', 'closed', 'rejected', 'duplicate'].includes(i.status));
  const resolvedMine = myIssues.filter((i) => ['resolved', 'closed'].includes(i.status));
  const nearby = nearbyRes?.data ?? [];
  const notifs = notifRes?.data ?? [];

  return (
    <div className="space-y-6">
      {/* Greeting + Prominent Report CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-surface p-5">
        <div>
          <div className="flex items-center gap-1.5 text-[12px] font-medium text-text-secondary">
            <MapPin className="h-3.5 w-3.5 text-brand" />
            {user?.locality || 'Pune'}, Maharashtra
          </div>
          <h1 className="mt-1 font-heading text-[24px] font-bold text-text-primary sm:text-[26px]">
            {t('citizen.greeting')}, {user?.name?.split(' ')[0]}
          </h1>
          <p className="mt-0.5 text-[13.5px] text-text-secondary">
            Report street problems in under a minute and track every step until verified repair.
          </p>
        </div>
        <Link to="/citizen/report">
          <Button size="lg" className="w-full sm:w-auto">
            <Plus className="h-4 w-4" />
            {t('nav.report')}
          </Button>
        </Link>
      </div>

      {/* Summary Metrics */}
      <div className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-lg border border-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <MetricTile label={t('citizen.activeSummary')} value={activeMine.length} accent="high" />
        <MetricTile label="Resolved Issues" value={resolvedMine.length} accent="brand" />
        <MetricTile label="Nearby Alerts" value={nearby.length} accent="blue" />
        <MetricTile label="Unread Updates" value={notifs.filter((n) => !n.isRead).length} accent="neutral" />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Neighborhood Map */}
        <div className="space-y-3 lg:col-span-7">
          <div className="flex items-center justify-between">
            <h2 className="text-[16px] font-semibold text-text-primary">{t('citizen.nearbyTitle')}</h2>
            <Link to="/citizen/map" className="text-[12.5px] font-medium text-brand hover:underline">Full map →</Link>
          </div>
          <div className="overflow-hidden rounded-xl border border-border bg-surface">
            <CivicMap issues={nearby} height="300px" showLegend showControls={false} />
          </div>

          {/* Nearby list so citizens can support existing issues */}
          <div className="divide-y divide-border rounded-xl border border-border bg-surface">
            {nearby.slice(0, 4).map((issue) => (
              <Link
                key={issue._id}
                to={`/citizen/complaints/${issue._id}`}
                className="flex items-center justify-between gap-3 p-3.5 transition-colors hover:bg-surface-muted/50"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="mono-id text-[11px] font-semibold text-brand">{issue.complaintId}</span>
                    <PriorityBadge level={issue.priorityLevel} score={issue.priorityScore} showScore />
                    <StatusBadge status={issue.status} />
                  </div>
                  <p className="mt-1 truncate text-[13.5px] font-medium text-text-primary">{issue.title}</p>
                  <p className="text-[11.5px] text-text-secondary">{issue.wardName} · {formatCategory(issue.category)}</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-md border border-border bg-bg px-2 py-1 text-[12px] font-medium text-text-secondary">
                  <ThumbsUp className="h-3 w-3" />
                  {issue.uniqueSupportCount ?? 1}
                </span>
              </Link>
            ))}
          </div>
        </div>

        {/* My Complaints & Updates */}
        <div className="space-y-5 lg:col-span-5">
          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="text-[16px] font-semibold text-text-primary">My Recent Issues</h2>
              <Link to="/citizen/complaints" className="text-[12.5px] font-medium text-brand hover:underline">View all →</Link>
            </div>
            {isLoading ? (
              <Skeleton className="h-36" />
            ) : myIssues.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border-strong bg-surface p-6 text-center text-[13px] text-text-secondary">
                No complaints reported yet.{' '}
                <Link to="/citizen/report" className="font-medium text-brand hover:underline">Submit your first report</Link>.
              </div>
            ) : (
              <div className="divide-y divide-border rounded-xl border border-border bg-surface">
                {myIssues.slice(0, 4).map((i) => (
                  <Link
                    key={i._id}
                    to={`/citizen/complaints/${i._id}`}
                    className="flex items-start justify-between gap-2 p-3.5 hover:bg-surface-muted/50"
                  >
                    <div className="min-w-0">
                      <span className="mono-id text-[11px] font-semibold text-brand">{i.complaintId}</span>
                      <p className="truncate text-[13.5px] font-medium text-text-primary">{i.title}</p>
                      <div className="mt-1 flex items-center gap-1.5">
                        <StatusBadge status={i.status} />
                        <PriorityBadge level={i.priorityLevel} />
                      </div>
                    </div>
                    <ArrowRight className="mt-2 h-4 w-4 shrink-0 text-text-secondary" />
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div>
            <div className="mb-2.5 flex items-center justify-between">
              <h2 className="flex items-center gap-1.5 text-[16px] font-semibold text-text-primary">
                <Bell className="h-4 w-4 text-text-secondary" />
                {t('citizen.recentUpdates')}
              </h2>
              <Link to="/citizen/notifications" className="text-[12.5px] font-medium text-brand hover:underline">All updates →</Link>
            </div>
            <div className="divide-y divide-border rounded-xl border border-border bg-surface">
              {notifs.length === 0 ? (
                <div className="p-4 text-[13px] text-text-secondary">No recent notifications.</div>
              ) : (
                notifs.slice(0, 4).map((n) => (
                  <div key={n._id} className="p-3.5">
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-[13px] font-semibold text-text-primary">{n.title}</span>
                      {!n.isRead && <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand" />}
                    </div>
                    <p className="mt-0.5 text-[12px] text-text-secondary">{n.message}</p>
                    <p className="mt-1 text-[11px] text-text-secondary">{formatRelative(n.createdAt)}</p>
                  </div>
                ))
              )}
            </div>
          </div>

          {resolvedMine.length > 0 && (
            <div className="flex items-center gap-3 rounded-xl border border-teal-200 bg-teal-50/70 p-4 text-[13px] text-teal-900 dark:border-teal-900 dark:bg-teal-950/30 dark:text-teal-200">
              <CheckCircle2 className="h-5 w-5 shrink-0 text-brand" />
              <span>{resolvedMine.length} of your reported issue(s) have been verified and resolved.</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
