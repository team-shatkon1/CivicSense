import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, MapPin, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import {
  ALLOWED_STATUS_TRANSITIONS,
  type IssueStatus,
  type PriorityBreakdown,
  type PriorityLevel,
} from '@civicsense/shared';
import { api } from '@/services/api';
import { BeforeAfterSlider } from '@/components/ui/BeforeAfterSlider';
import { PriorityBreakdownPanel } from '@/components/ui/PriorityBreakdownPanel';
import { Button, Input, PriorityBadge, Select, Skeleton, StatusBadge, Textarea } from '@/components/ui/primitives';
import { formatCategory, formatDateTime, formatSlaRemaining } from '@/utils/format';

export function OfficerComplaintDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();

  const [workerId, setWorkerId] = useState('');
  const [nextStatus, setNextStatus] = useState('');
  const [statusNote, setStatusNote] = useState('');
  const [overrideScore, setOverrideScore] = useState('');
  const [overrideReason, setOverrideReason] = useState('');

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
          slaDeadline?: string;
          slaBreached?: boolean;
          images: Array<{ url: string }>;
          departmentId?: { _id: string; name: string };
          assignedWorkerId?: { _id: string; name: string };
          emergencyCorridorImpact?: { corridorName: string; distanceMeters: number; isAffected: boolean };
          nearestEssentialService?: { name: string; type: string; distanceMeters: number };
        };
        timeline: Array<{ action: string; actorName: string; actorRole: string; note?: string; reason?: string; createdAt: string }>;
        priorityHistory: Array<{ previousScore: number; newScore: number; reason: string; createdAt: string }>;
        evidence: Array<{ _id: string; beforeImageUrl?: string; afterImages: Array<{ url: string }>; workNotes: string; status: string }>;
      }>(`/issues/${id}`),
  });

  const { data: workersRes } = useQuery({
    queryKey: ['workers'],
    queryFn: () => api.get<Array<{ _id: string; name: string; activeTasks: number; department?: { shortName: string } }>>('/workers'),
  });

  const assignMut = useMutation({
    mutationFn: () => api.post(`/issues/${id}/assign`, { workerId, note: statusNote || 'Assigned by officer.' }),
    onSuccess: () => {
      toast.success('Worker assigned & notified.');
      setWorkerId('');
      qc.invalidateQueries({ queryKey: ['issue', id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const statusMut = useMutation({
    mutationFn: () => api.patch(`/issues/${id}/status`, { status: nextStatus, note: statusNote }),
    onSuccess: () => {
      toast.success('Complaint status updated.');
      setNextStatus('');
      setStatusNote('');
      qc.invalidateQueries({ queryKey: ['issue', id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const overrideMut = useMutation({
    mutationFn: () => api.post(`/issues/${id}/priority`, { score: Number(overrideScore), reason: overrideReason }),
    onSuccess: () => {
      toast.success('Priority overridden and logged to Audit Trail.');
      setOverrideScore('');
      setOverrideReason('');
      qc.invalidateQueries({ queryKey: ['issue', id] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading || !data?.data) return <Skeleton className="h-96" />;
  const { issue, timeline, priorityHistory, evidence } = data.data;
  const allowedNext = ALLOWED_STATUS_TRANSITIONS[issue.status] ?? [];
  const sla = formatSlaRemaining(issue.slaDeadline, ['resolved', 'closed', 'rejected', 'duplicate'].includes(issue.status));

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <Link to="/officer/complaints" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-text-secondary hover:text-text-primary">
          <ArrowLeft className="h-4 w-4" /> Back to Complaints
        </Link>
        <Link to={`/officer/command-center?issue=${issue._id}`}>
          <Button size="xs" variant="secondary"><MapPin className="h-3.5 w-3.5" /> Show on Command Map</Button>
        </Link>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        <div className="space-y-4 lg:col-span-7">
          <div className="rounded-xl border border-border bg-surface p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="mono-id text-[12.5px] font-semibold text-brand">{issue.complaintId}</span>
              <div className="flex gap-1.5">
                <PriorityBadge level={issue.priorityLevel} score={issue.priorityScore} showScore />
                <StatusBadge status={issue.status} />
              </div>
            </div>
            <h1 className="mt-2 font-heading text-[22px] font-bold text-text-primary">{issue.title}</h1>
            <p className="mt-1.5 text-[13.5px] text-text-secondary">{issue.description}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-3 text-[12.5px] sm:grid-cols-4">
              <div><dt className="text-text-secondary">Category</dt><dd className="font-medium">{formatCategory(issue.category)}</dd></div>
              <div><dt className="text-text-secondary">Ward</dt><dd className="font-medium">{issue.wardName}</dd></div>
              <div><dt className="text-text-secondary">Supporters</dt><dd className="tabular-nums font-medium">{issue.uniqueSupportCount}</dd></div>
              <div><dt className="text-text-secondary">SLA Target</dt><dd className={sla.breached ? 'font-semibold text-[#DC2626]' : 'font-medium'}>{sla.label}</dd></div>
            </dl>
            {issue.emergencyCorridorImpact?.isAffected && (
              <div className="mt-3 flex items-center gap-2 rounded-md border border-red-200 bg-red-50 px-3 py-2 text-[12px] text-red-800 dark:border-red-900 dark:bg-red-950/40 dark:text-red-200">
                <ShieldAlert className="h-4 w-4 shrink-0" />
                Affects simulated corridor: {issue.emergencyCorridorImpact.corridorName} ({issue.emergencyCorridorImpact.distanceMeters}m away)
              </div>
            )}
          </div>

          {/* Evidence & Verification */}
          {evidence.length > 0 && (
            <div className="rounded-xl border border-border bg-surface p-4">
              <div className="mb-2 flex items-center justify-between">
                <h2 className="text-[14.5px] font-semibold text-text-primary">Submitted Repair Evidence</h2>
                <Link to="/officer/verification" className="text-[12px] font-medium text-brand hover:underline">Open Verification Console →</Link>
              </div>
              {evidence[0].beforeImageUrl && (
                <BeforeAfterSlider beforeUrl={evidence[0].beforeImageUrl} afterUrl={evidence[0].afterImages[0]?.url} />
              )}
              <p className="mt-2 text-[12.5px] text-text-secondary">{evidence[0].workNotes}</p>
            </div>
          )}

          {/* Assignment & Status State Machine */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-border bg-surface p-4 space-y-2.5">
              <h2 className="text-[14px] font-semibold text-text-primary">Assign Field Worker</h2>
              <p className="text-[12px] text-text-secondary">Current: {issue.assignedWorkerId?.name ?? 'Unassigned'}</p>
              <Select value={workerId} onChange={(e) => setWorkerId(e.target.value)}>
                <option value="">Select worker...</option>
                {(workersRes?.data ?? []).map((w) => (
                  <option key={w._id} value={w._id}>{w.name} ({w.department?.shortName ?? 'Gen'} · {w.activeTasks})</option>
                ))}
              </Select>
              <Button size="sm" className="w-full" disabled={!workerId} loading={assignMut.isPending} onClick={() => assignMut.mutate()}>
                Assign & Notify
              </Button>
            </div>

            <div className="rounded-xl border border-border bg-surface p-4 space-y-2.5">
              <h2 className="text-[14px] font-semibold text-text-primary">Update Status (State Machine)</h2>
              <Select value={nextStatus} onChange={(e) => setNextStatus(e.target.value)}>
                <option value="">Choose allowed next state...</option>
                {allowedNext.map((s) => <option key={s} value={s}>{s.replace(/_/g, ' ')}</option>)}
              </Select>
              <Input value={statusNote} onChange={(e) => setStatusNote(e.target.value)} placeholder="Transition note (optional)" />
              <Button size="sm" variant="secondary" className="w-full" disabled={!nextStatus} loading={statusMut.isPending} onClick={() => statusMut.mutate()}>
                Apply Transition
              </Button>
            </div>
          </div>

          {/* Audit Timeline */}
          <div className="rounded-xl border border-border bg-surface p-4">
            <h2 className="mb-3 text-[14.5px] font-semibold text-text-primary">Chronological Audit Timeline</h2>
            <ol className="space-y-3 border-l-2 border-border pl-4">
              {timeline.map((t, i) => (
                <li key={i} className="relative">
                  <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full bg-brand" />
                  <div className="flex flex-wrap justify-between gap-2 text-[13px]">
                    <span className="font-semibold text-text-primary">{t.action}</span>
                    <span className="mono-id text-[11px] text-text-secondary">{formatDateTime(t.createdAt)}</span>
                  </div>
                  <div className="text-[11.5px] text-text-secondary">{t.actorName} ({t.actorRole})</div>
                  {(t.note || t.reason) && <p className="mt-0.5 text-[12.5px] text-text-primary">{t.note || t.reason}</p>}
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

          {/* Manual Priority Override w/ Audit Reason */}
          <div className="space-y-2.5 rounded-xl border border-border bg-surface p-4">
            <h2 className="text-[13.5px] font-semibold text-text-primary">Manual Priority Override</h2>
            <p className="text-[11.5px] text-text-secondary">Mandatory documented reason is recorded permanently in Audit Logs.</p>
            <Input type="number" min={0} max={100} value={overrideScore} onChange={(e) => setOverrideScore(e.target.value)} placeholder="New score (0–100)" />
            <Textarea value={overrideReason} onChange={(e) => setOverrideReason(e.target.value)} placeholder="Documented engineering/safety justification (min 8 chars)..." />
            <Button
              size="sm"
              variant="outline"
              className="w-full"
              disabled={!overrideScore || overrideReason.trim().length < 8}
              loading={overrideMut.isPending}
              onClick={() => overrideMut.mutate()}
            >
              Apply Override & Audit Log
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
