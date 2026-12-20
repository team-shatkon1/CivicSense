import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, ClipboardCheck, Info, RotateCcw, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { RepairVerificationAiResult } from '@civicsense/shared';
import { api } from '@/services/api';
import { BeforeAfterSlider } from '@/components/ui/BeforeAfterSlider';
import { Button, DemoBadge, EmptyState, PageHeader, PriorityBadge, Skeleton, Textarea } from '@/components/ui/primitives';
import { formatCategory, formatDateTime } from '@/utils/format';

interface QueueItem {
  _id: string;
  beforeImageUrl?: string;
  afterImages: Array<{ url: string; caption?: string }>;
  workNotes: string;
  materialsUsed?: string;
  status: string;
  createdAt: string;
  aiAssessment?: RepairVerificationAiResult;
  workerId?: { name: string; email: string };
  issueId?: {
    _id: string;
    complaintId: string;
    title: string;
    category: string;
    address: string;
    wardName?: string;
    priorityScore: number;
    priorityLevel: 'critical' | 'high' | 'medium' | 'low';
  };
}

export function VerificationPage() {
  const qc = useQueryClient();
  const [filter, setFilter] = useState<'submitted' | 'approved' | 'rejected' | 'all'>('submitted');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  const { data, isLoading } = useQuery({
    queryKey: ['verification-queue', filter],
    queryFn: () => api.get<QueueItem[]>(`/verification/queue?status=${filter}`),
  });

  const list = data?.data ?? [];
  const active = list.find((item) => item._id === selectedId) ?? list[0] ?? null;

  const verifyMut = useMutation({
    mutationFn: (decision: 'approved' | 'rejected' | 'needs_more_evidence') =>
      api.post(`/issues/${active!.issueId!._id}/verify`, {
        decision,
        notes: notes.trim() || (decision === 'approved' ? 'Visually confirmed repair evidence matches complaint site.' : 'Requires rework/additional documentation.'),
        repairEvidenceId: active!._id,
      }),
    onSuccess: (_res, decision) => {
      toast.success(
        decision === 'approved'
          ? 'Repair approved! Complaint resolved & citizen notified.'
          : 'Decision recorded and field worker notified.'
      );
      setNotes('');
      setSelectedId(null);
      qc.invalidateQueries({ queryKey: ['verification-queue'] });
      qc.invalidateQueries({ queryKey: ['issues'] });
      qc.invalidateQueries({ queryKey: ['analytics'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Quality Assurance"
        title="AI-Assisted Repair Verification"
        description="Inspect before-and-after repair evidence visually. AI provides observations only — an authorized officer must approve every resolution."
        actions={
          <div className="inline-flex rounded-md border border-border bg-surface p-0.5 text-[12px]">
            {(['submitted', 'approved', 'rejected', 'all'] as const).map((st) => (
              <button
                key={st}
                onClick={() => { setFilter(st); setSelectedId(null); }}
                className={`rounded px-2.5 py-1 font-medium capitalize ${filter === st ? 'bg-brand text-brand-fg' : 'text-text-secondary'}`}
              >
                {st === 'submitted' ? 'Pending Review' : st}
              </button>
            ))}
          </div>
        }
      />

      {isLoading ? (
        <Skeleton className="h-96" />
      ) : list.length === 0 ? (
        <EmptyState
          icon={ClipboardCheck}
          title="Verification queue is clear"
          description="No repair submissions match the selected status filter right now."
        />
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          {/* Queue List */}
          <div className="space-y-2 lg:col-span-4">
            {list.map((item) => (
              <button
                key={item._id}
                type="button"
                onClick={() => setSelectedId(item._id)}
                className={`w-full rounded-lg border p-3 text-left transition-colors ${
                  active?._id === item._id
                    ? 'border-brand bg-brand-tint/60'
                    : 'border-border bg-surface hover:bg-surface-muted/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="mono-id text-[11px] font-semibold text-brand">
                    {item.issueId?.complaintId}
                  </span>
                  {item.issueId && (
                    <PriorityBadge level={item.issueId.priorityLevel} score={item.issueId.priorityScore} showScore />
                  )}
                </div>
                <p className="mt-1 line-clamp-2 text-[13.5px] font-semibold text-text-primary">
                  {item.issueId?.title}
                </p>
                <div className="mt-1 flex items-center justify-between text-[11.5px] text-text-secondary">
                  <span>{item.workerId?.name}</span>
                  <span className="capitalize">{item.status.replace(/_/g, ' ')}</span>
                </div>
              </button>
            ))}
          </div>

          {/* Active Comparison Console */}
          {active && active.issueId && (
            <div className="space-y-4 rounded-xl border border-border bg-surface p-5 lg:col-span-8">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="mono-id text-[12px] font-semibold text-brand">{active.issueId.complaintId}</span>
                  <h2 className="font-heading text-[20px] font-bold text-text-primary">{active.issueId.title}</h2>
                  <p className="text-[12.5px] text-text-secondary">
                    {active.issueId.address} · {formatCategory(active.issueId.category)} · Submitted {formatDateTime(active.createdAt)}
                  </p>
                </div>
                <DemoBadge label={active.aiAssessment?.provider === 'gemini' ? 'Gemini Assisted' : 'Rule-based Fallback'} />
              </div>

              {/* Interactive Before / After Slider */}
              {active.beforeImageUrl && active.afterImages?.[0]?.url ? (
                <BeforeAfterSlider beforeUrl={active.beforeImageUrl} afterUrl={active.afterImages[0].url} />
              ) : (
                <img src={active.afterImages?.[0]?.url} alt="Completion evidence" className="aspect-[4/3] w-full rounded-lg object-cover" />
              )}

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="rounded-lg border border-border bg-bg p-3.5 text-[13px]">
                  <div className="text-[11.5px] font-semibold uppercase tracking-wide text-text-secondary">
                    Worker Notes ({active.workerId?.name})
                  </div>
                  <p className="mt-1.5 text-text-primary">{active.workNotes}</p>
                  {active.materialsUsed && (
                    <p className="mt-2 text-[12px] text-text-secondary">
                      <strong>Materials:</strong> {active.materialsUsed}
                    </p>
                  )}
                </div>

                <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3.5 text-[12.5px] text-blue-950 dark:border-blue-900 dark:bg-blue-950/40 dark:text-blue-100">
                  <div className="flex items-center gap-1.5 text-[11.5px] font-semibold uppercase tracking-wide">
                    <Info className="h-3.5 w-3.5" />
                    AI-Assisted Observations
                  </div>
                  <div className="mt-1 font-semibold capitalize">
                    {(active.aiAssessment?.assessment ?? 'manual_review_required').replace(/_/g, ' ')}
                  </div>
                  <ul className="mt-1.5 list-disc space-y-1 pl-4 text-[12px]">
                    {(active.aiAssessment?.observations ?? []).map((obs, idx) => (
                      <li key={idx}>{obs}</li>
                    ))}
                  </ul>
                  <p className="mt-2 text-[11px] opacity-80">{active.aiAssessment?.disclaimer}</p>
                </div>
              </div>

              {active.status === 'submitted' && (
                <div className="space-y-3 border-t border-border pt-4">
                  <label className="block text-[12.5px] font-medium text-text-primary">
                    Officer Verification Decision Notes
                  </label>
                  <Textarea
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Record visual verification checks (site match, drainage clearance, patch compaction)..."
                  />
                  <div className="flex flex-wrap gap-2">
                    <Button loading={verifyMut.isPending} onClick={() => verifyMut.mutate('approved')}>
                      <CheckCircle2 className="h-4 w-4" /> Approve & Mark Resolved
                    </Button>
                    <Button variant="secondary" loading={verifyMut.isPending} onClick={() => verifyMut.mutate('needs_more_evidence')}>
                      <RotateCcw className="h-4 w-4" /> Request More Evidence
                    </Button>
                    <Button variant="danger" loading={verifyMut.isPending} onClick={() => verifyMut.mutate('rejected')}>
                      <XCircle className="h-4 w-4" /> Reject & Rework
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
