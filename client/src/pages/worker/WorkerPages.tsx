import { useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  MapPin,
  Navigation,
  Play,
  Upload,
} from 'lucide-react';
import { toast } from 'sonner';
import type { IssueStatus, PriorityLevel } from '@civicsense/shared';
import { api } from '@/services/api';
import { useAuth } from '@/hooks/useAuth';
import { Button, Input, MetricTile, PageHeader, PriorityBadge, Skeleton, StatusBadge, Textarea } from '@/components/ui/primitives';
import { compressImageFile, formatCategory, formatDateTime, formatSlaRemaining } from '@/utils/format';

interface WorkerTask {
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
  slaDeadline?: string;
  images?: Array<{ url: string }>;
  location: { coordinates: [number, number] };
}

export function WorkerDashboardPage() {
  const { user } = useAuth();
  const { data, isLoading } = useQuery({
    queryKey: ['issues', 'worker-mine'],
    queryFn: () => api.get<WorkerTask[]>('/issues?assignedToMe=true&limit=50&sort=priority'),
  });
  const tasks = data?.data ?? [];
  const active = tasks.filter((t) => ['assigned', 'in_progress', 'reopened'].includes(t.status));
  const pending = tasks.filter((t) => t.status === 'awaiting_verification');
  const completed = tasks.filter((t) => ['resolved', 'closed'].includes(t.status));

  return (
    <div className="space-y-5">
      <div className="rounded-xl border border-border bg-surface p-5">
        <h1 className="font-heading text-[24px] font-bold text-text-primary">
          Field Queue — {user?.name?.split(' ')[0]}
        </h1>
        <p className="mt-0.5 text-[13.5px] text-text-secondary">
          High-contrast mobile workspace. Work notes save locally if connectivity drops.
        </p>
      </div>

      <div className="grid grid-cols-3 divide-x divide-border overflow-hidden rounded-lg border border-border">
        <MetricTile label="Active" value={active.length} accent="high" />
        <MetricTile label="In Review" value={pending.length} accent="blue" />
        <MetricTile label="Completed" value={completed.length} accent="brand" />
      </div>

      {isLoading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="space-y-3">
          <h2 className="text-[16px] font-semibold text-text-primary">Today's Assigned Tasks</h2>
          {active.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border-strong bg-surface p-8 text-center text-[14px] text-text-secondary">
              No active assigned tasks right now.
            </div>
          ) : (
            active.map((t) => {
              const sla = formatSlaRemaining(t.slaDeadline, false);
              return (
                <Link
                  key={t._id}
                  to={`/worker/tasks/${t._id}`}
                  className="block rounded-xl border border-border bg-surface p-4 shadow-xs active:scale-[0.99]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="mono-id text-[12px] font-semibold text-brand">{t.complaintId}</span>
                    <div className="flex gap-1.5">
                      <PriorityBadge level={t.priorityLevel} score={t.priorityScore} showScore />
                      <StatusBadge status={t.status} />
                    </div>
                  </div>
                  <h3 className="mt-2 text-[16px] font-bold text-text-primary">{t.title}</h3>
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2 text-[13px] text-text-secondary">
                    <span className="inline-flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {t.address}</span>
                    <span className={sla.breached ? 'font-semibold text-[#DC2626]' : ''}>{sla.label}</span>
                  </div>
                </Link>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}

export function WorkerTasksPage() {
  const { data, isLoading } = useQuery({
    queryKey: ['issues', 'worker-mine'],
    queryFn: () => api.get<WorkerTask[]>('/issues?assignedToMe=true&limit=50&sort=priority'),
  });
  return (
    <div className="space-y-4">
      <PageHeader title="All Assigned Tasks" description="Tap any task to start work, navigate, or upload repair completion photos." />
      {isLoading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="space-y-2.5">
          {(data?.data ?? []).map((t) => (
            <Link key={t._id} to={`/worker/tasks/${t._id}`} className="block rounded-xl border border-border bg-surface p-4 hover:border-brand">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="mono-id text-[11.5px] font-semibold text-brand">{t.complaintId}</span>
                <div className="flex gap-1.5">
                  <PriorityBadge level={t.priorityLevel} score={t.priorityScore} showScore />
                  <StatusBadge status={t.status} />
                </div>
              </div>
              <div className="mt-1 text-[15px] font-semibold text-text-primary">{t.title}</div>
              <div className="mt-1 text-[12.5px] text-text-secondary">{t.address} · {formatCategory(t.category)}</div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

export function WorkerTaskDetailPage() {
  const { id } = useParams();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const draftKey = `civicsense_worker_note_${id}`;

  const [workNotes, setWorkNotes] = useState(() => localStorage.getItem(draftKey) || '');
  const [materials, setMaterials] = useState('');
  const [afterImages, setAfterImages] = useState<Array<{ url: string; caption?: string; isSample?: boolean }>>([]);
  const [uploading, setUploading] = useState(false);

  const { data, isLoading } = useQuery({
    queryKey: ['issue', id],
    queryFn: () =>
      api.get<{
        issue: WorkerTask;
        timeline: Array<{ action: string; note?: string; createdAt: string }>;
        evidence: Array<{ status: string; workNotes: string; afterImages: Array<{ url: string }> }>;
      }>(`/issues/${id}`),
  });

  const startMut = useMutation({
    mutationFn: () => api.patch(`/issues/${id}/status`, { status: 'in_progress', note: 'Field worker arrived on site and started repair.' }),
    onSuccess: () => {
      toast.success('Work started — citizen and officer notified.');
      qc.invalidateQueries({ queryKey: ['issue', id] });
      qc.invalidateQueries({ queryKey: ['issues'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const submitEvidenceMut = useMutation({
    mutationFn: () =>
      api.post(`/issues/${id}/evidence`, {
        workNotes,
        materialsUsed: materials,
        afterImages,
      }),
    onSuccess: () => {
      localStorage.removeItem(draftKey);
      toast.success('Completion evidence submitted for officer verification!');
      qc.invalidateQueries({ queryKey: ['issue', id] });
      qc.invalidateQueries({ queryKey: ['issues'] });
      qc.invalidateQueries({ queryKey: ['verification-queue'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const handleUpload = async (files: FileList | null) => {
    if (!files?.length) return;
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('folder', 'repairs');
      for (const f of Array.from(files).slice(0, 3)) {
        fd.append('images', await compressImageFile(f));
      }
      const res = await api.post<{ images: Array<{ url: string }> }>('/uploads/images', fd);
      setAfterImages((prev) => [...prev, ...(res.data?.images ?? [])]);
      toast.success('Repair photograph uploaded.');
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setUploading(false);
    }
  };

  if (isLoading || !data?.data) return <Skeleton className="h-96" />;
  const { issue, evidence } = data.data;
  const [lng, lat] = issue.location.coordinates;
  const mapsUrl = `https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}`;

  return (
    <div className="space-y-5">
      <Link to="/worker/dashboard" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-text-secondary hover:text-text-primary">
        <ArrowLeft className="h-4 w-4" /> Back to Queue
      </Link>

      <div className="rounded-xl border border-border bg-surface p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="mono-id text-[12px] font-semibold text-brand">{issue.complaintId}</span>
          <div className="flex gap-1.5">
            <PriorityBadge level={issue.priorityLevel} score={issue.priorityScore} showScore />
            <StatusBadge status={issue.status} />
          </div>
        </div>
        <h1 className="font-heading text-[22px] font-bold text-text-primary">{issue.title}</h1>
        <p className="text-[14px] text-text-secondary">{issue.description}</p>
        <p className="flex items-center gap-1.5 text-[13.5px] font-medium text-text-primary">
          <MapPin className="h-4 w-4 text-brand" /> {issue.address}
        </p>

        {issue.images?.[0]?.url && (
          <div>
            <div className="mb-1 text-[11.5px] font-semibold uppercase tracking-wide text-text-secondary">Original Issue Photo</div>
            <img src={issue.images[0].url} alt="Original issue" className="aspect-[4/3] max-h-64 w-full rounded-lg border border-border object-cover" />
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <a
            href={mapsUrl}
            target="_blank"
            rel="noreferrer"
            className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-md border border-border-strong bg-bg px-4 text-[14px] font-semibold text-text-primary hover:bg-surface-muted"
          >
            <Navigation className="h-4 w-4 text-brand" /> Open Directions
          </a>
          {['assigned', 'reopened'].includes(issue.status) && (
            <Button size="lg" className="min-h-[46px]" loading={startMut.isPending} onClick={() => startMut.mutate()}>
              <Play className="h-4 w-4" /> Start Work
            </Button>
          )}
        </div>
      </div>

      {/* Upload Completion Evidence */}
      {['assigned', 'in_progress', 'reopened'].includes(issue.status) && (
        <div className="space-y-4 rounded-xl border border-border bg-surface p-5">
          <h2 className="text-[16px] font-bold text-text-primary">Submit Completion Evidence</h2>
          <div>
            <label className="mb-1 block text-[13px] font-medium">Work Notes (auto-saved offline)</label>
            <Textarea
              value={workNotes}
              onChange={(e) => {
                setWorkNotes(e.target.value);
                localStorage.setItem(draftKey, e.target.value);
              }}
              placeholder="Describe desilting, asphalt patching, materials, and safety checks completed..."
            />
          </div>
          <div>
            <label className="mb-1 block text-[13px] font-medium">Materials Used (optional)</label>
            <Input value={materials} onChange={(e) => setMaterials(e.target.value)} placeholder="e.g. Hot-mix asphalt, jetting unit" />
          </div>

          <div className="space-y-2.5">
            <input ref={fileRef} type="file" accept="image/*" capture="environment" className="hidden" onChange={(e) => handleUpload(e.target.files)} />
            <div className="flex flex-wrap gap-2">
              <Button size="lg" variant="secondary" loading={uploading} onClick={() => fileRef.current?.click()}>
                <Camera className="h-4 w-4" /> Take / Upload After Photo
              </Button>
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  const sample = issue.category.includes('drain') || issue.category.includes('water')
                    ? '/samples/drainage-cleaned-after.jpg'
                    : '/samples/pothole-repaired-after.jpg';
                  setAfterImages([{ url: sample, caption: 'Sample repaired evidence', isSample: true }]);
                  toast.info('Attached matched demo repair photo.');
                }}
              >
                <Upload className="h-3.5 w-3.5" /> Use Demo After Photo
              </Button>
            </div>

            {afterImages.length > 0 && (
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                {afterImages.map((img, i) => (
                  <img key={i} src={img.url} alt="After repair" className="aspect-[4/3] w-full rounded-lg border border-border object-cover" />
                ))}
              </div>
            )}
          </div>

          <Button
            size="lg"
            className="min-h-[48px] w-full"
            disabled={workNotes.trim().length < 5 || afterImages.length === 0}
            loading={submitEvidenceMut.isPending}
            onClick={() => submitEvidenceMut.mutate()}
          >
            <CheckCircle2 className="h-4 w-4" /> Submit Completed Work for Verification
          </Button>
        </div>
      )}

      {evidence.length > 0 && (
        <div className="rounded-xl border border-border bg-surface p-4 text-[13px]">
          <div className="font-semibold text-text-primary">Submission History</div>
          {evidence.map((e, i) => (
            <div key={i} className="mt-2 rounded-md border border-border bg-bg p-3">
              <div className="flex justify-between">
                <span className="font-medium capitalize">Status: {e.status.replace(/_/g, ' ')}</span>
              </div>
              <p className="mt-1 text-text-secondary">{e.workNotes}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function WorkerHistoryPage() {
  const { data } = useQuery({
    queryKey: ['issues', 'worker-mine'],
    queryFn: () => api.get<WorkerTask[]>('/issues?assignedToMe=true&limit=50'),
  });
  const history = (data?.data ?? []).filter((t) => ['awaiting_verification', 'resolved', 'closed'].includes(t.status));
  return (
    <div className="space-y-4">
      <PageHeader title="Completed & Pending Review" description="Track verification status of your submitted field repairs." />
      <div className="divide-y divide-border rounded-xl border border-border bg-surface">
        {history.length === 0 ? (
          <div className="p-8 text-center text-[13.5px] text-text-secondary">No completed tasks yet.</div>
        ) : (
          history.map((t) => (
            <Link key={t._id} to={`/worker/tasks/${t._id}`} className="flex items-center justify-between gap-3 p-4 hover:bg-surface-muted/40">
              <div>
                <span className="mono-id text-[11px] font-semibold text-brand">{t.complaintId}</span>
                <div className="font-medium text-text-primary">{t.title}</div>
                <div className="text-[12px] text-text-secondary">{t.address}</div>
              </div>
              <StatusBadge status={t.status} />
            </Link>
          ))
        )}
      </div>
      <span className="hidden">{formatDateTime(new Date().toISOString())}</span>
    </div>
  );
}
