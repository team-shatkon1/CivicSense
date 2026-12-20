import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Search, ShieldCheck, Clock } from 'lucide-react';
import { api } from '@/services/api';
import { BeforeAfterSlider } from '@/components/ui/BeforeAfterSlider';
import { PriorityBreakdownPanel } from '@/components/ui/PriorityBreakdownPanel';
import { Button, DemoBadge, ErrorBanner, Input, PageHeader, PriorityBadge, StatusBadge } from '@/components/ui/primitives';
import { formatCategory, formatDateTime, formatSlaRemaining } from '@/utils/format';
import type { IssueStatus, PriorityBreakdown, PriorityLevel } from '@civicsense/shared';

interface TrackResponse {
  issue: {
    complaintId: string;
    title: string;
    description: string;
    category: string;
    wardName?: string;
    address: string;
    status: IssueStatus;
    priorityLevel: PriorityLevel;
    priorityScore: number;
    priorityBreakdown: PriorityBreakdown;
    uniqueSupportCount: number;
    slaDeadline?: string;
    resolvedAt?: string;
    images?: Array<{ url: string }>;
    departmentId?: { name: string; shortName: string };
  };
  timeline: Array<{ action: string; note?: string; actorRole: string; createdAt: string }>;
  approvedEvidence: Array<{ _id: string; beforeImageUrl?: string; afterImages: Array<{ url: string }>; workNotes: string }>;
}

const QUICK_DEMO_IDS = [
  { id: 'CS-PNQ-2026-900101', label: 'Katraj Drain (Story 1)' },
  { id: 'CS-PNQ-2026-900102', label: 'JM Rd Manhole (Override)' },
  { id: 'CS-PNQ-2026-880201', label: 'Resolved Repair' },
];

export function TrackComplaintPage() {
  const [params, setParams] = useSearchParams();
  const initialId = params.get('id') || '';
  const [inputId, setInputId] = useState(initialId);
  const [activeId, setActiveId] = useState(initialId);

  useEffect(() => {
    const q = params.get('id') || '';
    if (q) {
      setInputId(q);
      setActiveId(q);
    }
  }, [params]);

  const { data, isFetching, error } = useQuery({
    queryKey: ['track', activeId],
    queryFn: () => api.get<TrackResponse>(`/issues/track/${encodeURIComponent(activeId)}`),
    enabled: activeId.trim().length >= 4,
    retry: false,
  });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputId.trim();
    if (!cleaned) return;
    setActiveId(cleaned);
    setParams({ id: cleaned });
  };

  const track = data?.data;
  const sla = track ? formatSlaRemaining(track.issue.slaDeadline, ['resolved', 'closed'].includes(track.issue.status)) : null;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 sm:px-6">
      <PageHeader
        eyebrow="Public Tracking"
        title="Track a Civic Complaint"
        description="Enter a complaint ID (e.g. CS-PNQ-2026-900101) to view status, department ownership, and verified repair evidence."
        actions={<DemoBadge label="Privacy-safe public view" />}
      />

      <form onSubmit={submit} className="mb-3 flex flex-wrap gap-2">
        <div className="relative flex-1 min-w-[240px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-text-secondary" />
          <Input
            value={inputId}
            onChange={(e) => setInputId(e.target.value)}
            placeholder="Enter Complaint ID or tracking token..."
            className="pl-9 font-mono"
          />
        </div>
        <Button type="submit" loading={isFetching}>Track Status</Button>
      </form>

      <div className="mb-6 flex flex-wrap items-center gap-2 text-[12px] text-text-secondary">
        <span>Try demo IDs:</span>
        {QUICK_DEMO_IDS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => { setInputId(item.id); setActiveId(item.id); setParams({ id: item.id }); }}
            className="inline-flex items-center gap-1.5 rounded-md border border-border bg-surface px-2.5 py-1 text-text-primary hover:border-brand hover:bg-brand-tint"
          >
            <span className="mono-id font-semibold text-brand">{item.id}</span>
            <span className="text-[11px] text-text-secondary">· {item.label}</span>
          </button>
        ))}
      </div>

      {error && <ErrorBanner message={(error as Error).message || 'Complaint not found.'} />}

      {track && (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
          <div className="space-y-4 lg:col-span-7">
            <div className="rounded-lg border border-border bg-surface p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="mono-id text-[12.5px] font-semibold text-brand">{track.issue.complaintId}</span>
                <div className="flex items-center gap-2">
                  <PriorityBadge level={track.issue.priorityLevel} score={track.issue.priorityScore} showScore />
                  <StatusBadge status={track.issue.status} />
                </div>
              </div>
              <h2 className="mt-2 font-heading text-[20px] font-bold text-text-primary">{track.issue.title}</h2>
              <p className="mt-1.5 text-[13.5px] text-text-secondary">{track.issue.description}</p>

              <dl className="mt-4 grid grid-cols-2 gap-3 border-t border-border pt-4 text-[13px] sm:grid-cols-4">
                <div>
                  <dt className="text-[11.5px] text-text-secondary">Category</dt>
                  <dd className="font-medium">{formatCategory(track.issue.category)}</dd>
                </div>
                <div>
                  <dt className="text-[11.5px] text-text-secondary">Locality</dt>
                  <dd className="font-medium">{track.issue.wardName ?? 'Pune'}</dd>
                </div>
                <div>
                  <dt className="text-[11.5px] text-text-secondary">Department</dt>
                  <dd className="font-medium">{track.issue.departmentId?.shortName ?? 'Routing'}</dd>
                </div>
                <div>
                  <dt className="text-[11.5px] text-text-secondary">Target SLA</dt>
                  <dd className={`inline-flex items-center gap-1 font-medium ${sla?.breached ? 'text-[#DC2626]' : 'text-text-primary'}`}>
                    <Clock className="h-3.5 w-3.5" />
                    {sla?.label}
                  </dd>
                </div>
              </dl>
            </div>

            {track.approvedEvidence.length > 0 && track.approvedEvidence[0].beforeImageUrl && (
              <div className="rounded-lg border border-border bg-surface p-4">
                <h3 className="mb-2 flex items-center gap-1.5 text-[14px] font-semibold text-text-primary">
                  <ShieldCheck className="h-4 w-4 text-brand" />
                  Verified Repair Evidence
                </h3>
                <BeforeAfterSlider
                  beforeUrl={track.approvedEvidence[0].beforeImageUrl}
                  afterUrl={track.approvedEvidence[0].afterImages[0]?.url}
                />
                <p className="mt-2 text-[12.5px] text-text-secondary">{track.approvedEvidence[0].workNotes}</p>
              </div>
            )}

            <div className="rounded-lg border border-border bg-surface p-4">
              <h3 className="mb-3 text-[14px] font-semibold text-text-primary">Activity Timeline</h3>
              <ol className="space-y-3 border-l-2 border-border pl-4">
                {track.timeline.map((step, idx) => (
                  <li key={idx} className="relative">
                    <span className="absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full border-2 border-surface bg-brand" />
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
                      <span className="font-semibold text-text-primary">{step.action}</span>
                      <span className="mono-id text-[11px] text-text-secondary">{formatDateTime(step.createdAt)}</span>
                    </div>
                    {step.note && <p className="mt-0.5 text-[12.5px] text-text-secondary">{step.note}</p>}
                  </li>
                ))}
              </ol>
            </div>
          </div>

          <div className="space-y-4 lg:col-span-5">
            {track.issue.images?.[0]?.url && (
              <img
                src={track.issue.images[0].url}
                alt="Reported civic issue"
                className="aspect-[4/3] w-full rounded-lg border border-border object-cover"
              />
            )}
            <PriorityBreakdownPanel breakdown={track.issue.priorityBreakdown} />
          </div>
        </div>
      )}
    </div>
  );
}
