import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CheckCircle2, RotateCcw, Star, ThumbsUp, ArrowLeft } from 'lucide-react';
import { toast } from 'sonner';
import type { IssueStatus, PriorityBreakdown, PriorityLevel } from '@civicsense/shared';
import { api } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import { CivicMap, type MapIssueItem } from '@/components/maps/CivicMap';
import { BeforeAfterSlider } from '@/components/ui/BeforeAfterSlider';
import { PriorityBreakdownPanel } from '@/components/ui/PriorityBreakdownPanel';
import { Button, Input, PageHeader, PriorityBadge, Skeleton, StatusBadge, Textarea } from '@/components/ui/primitives';
import { formatCategory, formatDateTime, formatRelative } from '@/utils/format';

export function CitizenComplaintsListPage() {
  const [tab, setTab] = useState<'mine' | 'nearby'>('mine');
  const { data, isLoading } = useQuery({
    queryKey: ['issues', 'citizen-list', tab],
    queryFn: () =>
      tab === 'mine'
        ? api.get<MapIssueItem[]>('/issues?mine=true&limit=50&sort=newest')
        : api.get<MapIssueItem[]>('/issues?limit=50&sort=priority'),
  });
  const issues = data?.data ?? [];

  return (
    <div className="space-y-4">
      <PageHeader
        title={tab === 'mine' ? 'My Complaints' : 'City Active Issues'}
        description="Track status updates or support existing issues in your locality."
        actions={
          <div className="inline-flex rounded-md border border-border bg-surface p-0.5">
            <button onClick={() => setTab('mine')} className={`rounded px-3 py-1.5 text-[12.5px] font-medium ${tab === 'mine' ? 'bg-brand text-brand-fg' : 'text-text-secondary'}`}>My Issues</button>
            <button onClick={() => setTab('nearby')} className={`rounded px-3 py-1.5 text-[12.5px] font-medium ${tab === 'nearby' ? 'bg-brand text-brand-fg' : 'text-text-secondary'}`}>Explore & Support</button>
          </div>
        }
      />

      {isLoading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="divide-y divide-border rounded-xl border border-border bg-surface">
          {issues.length === 0 ? (
            <div className="p-8 text-center text-[13.5px] text-text-secondary">No complaints found.</div>
          ) : (
            issues.map((i) => (
              <Link key={i._id} to={`/citizen/complaints/${i._id}`} className="flex flex-wrap items-center justify-between gap-3 p-4 hover:bg-surface-muted/40">
                <div className="min-w-[220px] flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="mono-id text-[11.5px] font-semibold text-brand">{i.complaintId}</span>
                    <PriorityBadge level={i.priorityLevel} score={i.priorityScore} showScore />
                    <StatusBadge status={i.status} />
                  </div>
                  <p className="mt-1 font-medium text-text-primary">{i.title}</p>
                  <p className="text-[12px] text-text-secondary">{i.wardName} · {formatCategory(i.category)}</p>
                </div>
                <span className="inline-flex items-center gap-1 rounded border border-border bg-bg px-2.5 py-1 text-[12px] font-medium">
                  <ThumbsUp className="h-3.5 w-3.5 text-brand" /> {i.uniqueSupportCount ?? 1}
                </span>
              </Link>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function CitizenComplaintDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reopenReason, setReopenReason] = useState('');
  const [showReopen, setShowReopen] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['issue', id],
    queryFn: () =>
      api.get<{
        issue: {
          _id: string;
          complaintId: string;
          title: string;
          description: string;
          category: string;
          address: string;
          wardName?: string;
          status: IssueStatus;
          priorityLevel: PriorityLevel;
          priorityScore: number;
          priorityBreakdown: PriorityBreakdown;
          uniqueSupportCount: number;
          images: Array<{ url: string }>;
          departmentId?: { name: string };
        };
        hasSupported: boolean;
        timeline: Array<{ action: string; note?: string; actorName: string; createdAt: string }>;
        priorityHistory: Array<{ previousScore: number; newScore: number; reason: string; createdAt: string }>;
        evidence: Array<{ beforeImageUrl?: string; afterImages: Array<{ url: string }>; workNotes: string; status: string }>;
        feedback: Array<{ rating: number; comment?: string }>;
      }>(`/issues/${id}`),
  });

  const supportMut = useMutation({
    mutationFn: () => api.post(`/issues/${id}/support`, {}),
    onSuccess: () => {
      toast.success('Support recorded — dynamic priority recalculated.');
      qc.invalidateQueries({ queryKey: ['issue', id] });
      qc.invalidateQueries({ queryKey: ['issues'] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const feedbackMut = useMutation({
    mutationFn: () => api.post(`/issues/${id}/feedback`, { rating, comment, confirmedResolved: true }),
    onSuccess: () => {
      toast.success('Thank you for your feedback.');
      qc.invalidateQueries({ queryKey: ['issue', id] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const reopenMut = useMutation({
    mutationFn: () => api.post(`/issues/${id}/reopen`, { reason: reopenReason }),
    onSuccess: () => {
      toast.success('Complaint reopened for officer review.');
      setShowReopen(false);
      qc.invalidateQueries({ queryKey: ['issue', id] });
    },
    onError: (err: Error) => toast.error(err.message),
  });

  if (isLoading || !data?.data) return <Skeleton className="h-96" />;
  const { issue, hasSupported, timeline, priorityHistory, evidence, feedback } = data.data;
  const approvedEv = evidence.find((e) => e.status === 'approved');

  return (
    <div className="space-y-5">
      <Link to="/citizen/complaints" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-text-secondary hover:text-text-primary">
        <ArrowLeft className="h-4 w-4" /> Back to Complaints
      </Link>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-xl border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="mono-id text-[12px] font-semibold text-brand">{issue.complaintId}</span>
              <div className="flex gap-1.5">
                <PriorityBadge level={issue.priorityLevel} score={issue.priorityScore} showScore />
                <StatusBadge status={issue.status} />
              </div>
            </div>
            <h1 className="mt-2 font-heading text-[22px] font-bold text-text-primary">{issue.title}</h1>
            <p className="mt-1.5 text-[13.5px] text-text-secondary">{issue.description}</p>
            <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[12.5px] text-text-secondary">
              <span>{formatCategory(issue.category)}</span>
              <span>{issue.wardName}</span>
              <span>Dept: {issue.departmentId?.name ?? 'Pending routing'}</span>
            </div>

            <div className="mt-4 flex flex-wrap gap-2 border-t border-border pt-4">
              <Button
                variant={hasSupported ? 'secondary' : 'primary'}
                size="sm"
                disabled={hasSupported}
                loading={supportMut.isPending}
                onClick={() => supportMut.mutate()}
              >
                <ThumbsUp className="h-3.5 w-3.5" />
                {hasSupported ? `Supported (${issue.uniqueSupportCount})` : `Support This Issue (${issue.uniqueSupportCount})`}
              </Button>
              {['resolved', 'closed'].includes(issue.status) && (
                <Button variant="outline" size="sm" onClick={() => setShowReopen(!showReopen)}>
                  <RotateCcw className="h-3.5 w-3.5" /> Issue Not Fixed — Reopen
                </Button>
              )}
            </div>

            {showReopen && (
              <div className="mt-3 space-y-2 rounded-lg border border-border bg-bg p-3">
                <Textarea value={reopenReason} onChange={(e) => setReopenReason(e.target.value)} placeholder="Explain why this issue needs reopening..." />
                <Button size="sm" variant="danger" loading={reopenMut.isPending} onClick={() => reopenMut.mutate()}>
                  Submit Reopen Request
                </Button>
              </div>
            )}
          </div>

          {approvedEv?.beforeImageUrl && (
            <div className="rounded-xl border border-border bg-surface p-4">
              <h2 className="mb-2 flex items-center gap-1.5 text-[14.5px] font-semibold text-text-primary">
                <CheckCircle2 className="h-4 w-4 text-brand" /> Verified Repair Before & After
              </h2>
              <BeforeAfterSlider beforeUrl={approvedEv.beforeImageUrl} afterUrl={approvedEv.afterImages[0]?.url} />
              <p className="mt-2 text-[12.5px] text-text-secondary">{approvedEv.workNotes}</p>
            </div>
          )}

          {['resolved', 'closed'].includes(issue.status) && feedback.length === 0 && (
            <div className="rounded-xl border border-border bg-surface p-4">
              <h2 className="text-[14.5px] font-semibold text-text-primary">Rate this resolution</h2>
              <div className="mt-2 flex gap-1">
                {[1, 2, 3, 4, 5].map((n) => (
                  <button key={n} type="button" onClick={() => setRating(n)} aria-label={`${n} stars`}>
                    <Star className={`h-5 w-5 ${n <= rating ? 'fill-[#CA8A04] text-[#CA8A04]' : 'text-border-strong'}`} />
                  </button>
                ))}
              </div>
              <Textarea className="mt-2" value={comment} onChange={(e) => setComment(e.target.value)} placeholder="Share feedback on repair quality..." />
              <Button size="sm" className="mt-2" loading={feedbackMut.isPending} onClick={() => feedbackMut.mutate()}>
                Submit Feedback
              </Button>
            </div>
          )}

          <div className="rounded-xl border border-border bg-surface p-4">
            <h2 className="mb-3 text-[14.5px] font-semibold text-text-primary">Timeline</h2>
            <ol className="space-y-3 border-l-2 border-border pl-4">
              {timeline.map((t, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand" />
                  <div className="flex justify-between gap-2 text-[13px]">
                    <span className="font-semibold">{t.action}</span>
                    <span className="mono-id text-[11px] text-text-secondary">{formatDateTime(t.createdAt)}</span>
                  </div>
                  {t.note && <p className="text-[12.5px] text-text-secondary">{t.note}</p>}
                </li>
              ))}
            </ol>
          </div>
        </div>

        <div className="space-y-4 lg:col-span-5">
          {issue.images?.[0]?.url && (
            <img src={issue.images[0].url} alt={issue.title} className="aspect-[4/3] w-full rounded-xl border border-border object-cover" />
          )}
          <PriorityBreakdownPanel breakdown={issue.priorityBreakdown} history={priorityHistory} />
        </div>
      </div>
    </div>
  );
}

export function CitizenMapPage() {
  const { data } = useQuery({
    queryKey: ['issues', 'citizen-map'],
    queryFn: () => api.get<MapIssueItem[]>('/issues?limit=150'),
  });
  return (
    <div className="space-y-3">
      <PageHeader title="Neighborhood Issue Map" description="Inspect nearby issues and tap markers to support existing reports." />
      <div className="overflow-hidden rounded-xl border border-border">
        <CivicMap issues={data?.data ?? []} height="580px" showLegend />
      </div>
    </div>
  );
}

export function CitizenNotificationsPage() {
  const qc = useQueryClient();
  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get<Array<{ _id: string; title: string; message: string; isRead: boolean; link?: string; createdAt: string }>>('/notifications'),
  });
  const markAll = async () => {
    await api.patch('/notifications/read-all');
    qc.invalidateQueries({ queryKey: ['notifications'] });
    toast.success('All notifications marked read.');
  };
  const items = data?.data ?? [];
  return (
    <div className="space-y-4">
      <PageHeader
        title="Notifications"
        actions={<Button size="sm" variant="secondary" onClick={markAll}>Mark all read</Button>}
      />
      <div className="divide-y divide-border rounded-xl border border-border bg-surface">
        {items.length === 0 ? (
          <div className="p-8 text-center text-[13.5px] text-text-secondary">
            <Bell className="mx-auto mb-2 h-6 w-6 opacity-50" /> You're all caught up.
          </div>
        ) : (
          items.map((n) => (
            <div key={n._id} className="flex items-start justify-between gap-3 p-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-text-primary">{n.title}</span>
                  {!n.isRead && <span className="h-2 w-2 rounded-full bg-brand" />}
                </div>
                <p className="mt-0.5 text-[13px] text-text-secondary">{n.message}</p>
                <p className="mt-1 text-[11.5px] text-text-secondary">{formatRelative(n.createdAt)}</p>
              </div>
              {n.link && <Link to={n.link} className="text-[12.5px] font-medium text-brand hover:underline">Open →</Link>}
            </div>
          ))
        )}
      </div>
    </div>
  );
}

export function CitizenProfilePage() {
  const { user, refreshUser } = useAuth();
  const [name, setName] = useState(user?.name ?? '');
  const [locality, setLocality] = useState(user?.locality ?? '');
  const [phone, setPhone] = useState(user?.phone ?? '');
  const [saving, setSaving] = useState(false);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await api.patch('/auth/profile', { name, locality, phone });
      await refreshUser();
      toast.success('Profile updated.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl">
      <PageHeader title="Citizen Profile" description="Manage your locality and contact preferences." />
      <form onSubmit={save} className="space-y-4 rounded-xl border border-border bg-surface p-5">
        <div>
          <label className="mb-1 block text-[12.5px] font-medium">Full Name</label>
          <Input value={name} onChange={(e) => setName(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-[12.5px] font-medium">Email</label>
          <Input value={user?.email ?? ''} disabled />
        </div>
        <div>
          <label className="mb-1 block text-[12.5px] font-medium">Locality</label>
          <Input value={locality} onChange={(e) => setLocality(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-[12.5px] font-medium">Phone (private — never published)</label>
          <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+91-..." />
        </div>
        <Button type="submit" loading={saving}>Save Changes</Button>
      </form>
    </div>
  );
}
