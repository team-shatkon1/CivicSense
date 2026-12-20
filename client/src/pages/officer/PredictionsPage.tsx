import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Activity, PlusCircle } from 'lucide-react';
import { toast } from 'sonner';
import type { PriorityLevel, WeatherScenario } from '@civicsense/shared';
import { api } from '@/services/api';
import { Button, DemoBadge, PageHeader, PriorityBadge, Select, Skeleton } from '@/components/ui/primitives';

interface RiskItem {
  locality: string;
  wardId: string;
  wardName: string;
  infrastructureType: string;
  location: { type: 'Point'; coordinates: [number, number] };
  riskIndex: number;
  riskLevel: PriorityLevel;
  factors: Array<{ name: string; score: number; maxScore: number; detail: string }>;
  supportingIssues: Array<{ issueId: string; complaintId: string; title: string }>;
  suggestedInspection: string;
  recommendedAction: string;
  dataSource: string;
  lastCalculatedAt: string;
}

export function PredictionsPage() {
  const qc = useQueryClient();
  const [scenario, setScenario] = useState<WeatherScenario>('heavy');

  const { data, isLoading } = useQuery({
    queryKey: ['predictions', scenario],
    queryFn: () => api.get<{ disclaimer: string; items: RiskItem[] }>(`/predictions?scenario=${scenario}`),
  });
  const { data: tasksRes } = useQuery({
    queryKey: ['preventive-tasks'],
    queryFn: () => api.get<Array<{ _id: string; taskCode: string; title: string; status: string; riskScore?: number }>>('/preventive-tasks'),
  });

  const createTask = useMutation({
    mutationFn: (r: RiskItem) =>
      api.post('/preventive-tasks', {
        title: `${r.suggestedInspection} — ${r.wardName}`,
        description: `${r.recommendedAction} Linked risk index: ${r.riskIndex}/100 under ${scenario} rainfall.`,
        wardId: r.wardId,
        riskScore: r.riskIndex,
        relatedIssueIds: r.supportingIssues.map((s) => s.issueId),
        lng: r.location.coordinates[0],
        lat: r.location.coordinates[1],
        address: `${r.locality}, ${r.wardName}, Pune`,
        sourceType: 'predictive_engine',
      }),
    onSuccess: () => {
      toast.success('Preventive inspection task created.');
      qc.invalidateQueries({ queryKey: ['preventive-tasks'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const items = data?.data?.items ?? [];

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Explainable Rule-Based Engine v1"
        title="Predictive Infrastructure Failure Risk"
        description="Identifies infrastructure zones likely to degrade from recurring complaints, rainfall exposure, and repair churn."
        actions={
          <>
            <Select value={scenario} onChange={(e) => setScenario(e.target.value as WeatherScenario)} className="w-40">
              <option value="normal">Normal Weather</option>
              <option value="light">Light Rainfall</option>
              <option value="heavy">Heavy Rainfall</option>
              <option value="extreme">Extreme Rainfall</option>
            </Select>
            <DemoBadge label="Heuristic Risk Index" />
          </>
        }
      />

      <div className="rounded-md border border-border bg-surface-muted px-3.5 py-2 text-[12px] text-text-secondary">
        {data?.data?.disclaimer || 'Risk Index (0–100) is an explainable heuristic indicator — NOT a statistically validated probability of failure.'}
      </div>

      {isLoading ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {items.slice(0, 10).map((r, idx) => (
            <div key={`${r.wardId}-${r.infrastructureType}-${idx}`} className="flex flex-col rounded-xl border border-border bg-surface p-4">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-semibold uppercase tracking-wide text-text-secondary">
                    {r.wardName} · {r.infrastructureType.replace(/_/g, ' ')}
                  </div>
                  <h2 className="mt-0.5 text-[15.5px] font-bold text-text-primary">{r.locality}</h2>
                </div>
                <div className="text-right">
                  <div className="tabular-nums font-heading text-[26px] font-bold leading-none text-text-primary">
                    {r.riskIndex}<span className="text-[12px] font-normal text-text-secondary">/100</span>
                  </div>
                  <PriorityBadge level={r.riskLevel} className="mt-1" />
                </div>
              </div>

              <div className="mt-3 space-y-1.5 border-t border-border pt-3">
                {r.factors.map((f) => (
                  <div key={f.name} className="flex items-center justify-between text-[12px]">
                    <span className="text-text-secondary">{f.name}</span>
                    <span className="mono-id font-medium text-text-primary">{f.score}/{f.maxScore}</span>
                  </div>
                ))}
              </div>

              <div className="mt-3 rounded-md bg-bg p-2.5 text-[12.5px]">
                <span className="font-semibold text-text-primary">Recommendation:</span> {r.recommendedAction}
              </div>

              <div className="mt-auto flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
                <div className="flex flex-wrap gap-1">
                  {r.supportingIssues.slice(0, 3).map((s) => (
                    <span key={s.issueId} className="mono-id rounded bg-surface-muted px-1.5 py-0.5 text-[10.5px] text-text-secondary">
                      {s.complaintId.slice(-6)}
                    </span>
                  ))}
                </div>
                <Button size="xs" loading={createTask.isPending} onClick={() => createTask.mutate(r)}>
                  <PlusCircle className="h-3.5 w-3.5" /> Create Preventive Task
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Scheduled Preventive Tasks */}
      <div className="rounded-xl border border-border bg-surface">
        <div className="flex items-center justify-between border-b border-border px-4 py-3">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-text-primary">
            <Activity className="h-4 w-4 text-brand" /> Scheduled Preventive Tasks
          </h2>
          <span className="mono-id text-[12px] text-text-secondary">{tasksRes?.data?.length ?? 0} total</span>
        </div>
        <div className="divide-y divide-border">
          {(tasksRes?.data ?? []).map((t) => (
            <div key={t._id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-[13px]">
              <div>
                <span className="mono-id mr-2 text-[11.5px] font-semibold text-brand">{t.taskCode}</span>
                <span className="font-medium text-text-primary">{t.title}</span>
              </div>
              <span className="rounded border border-border bg-bg px-2 py-0.5 text-[11.5px] capitalize">{t.status.replace(/_/g, ' ')}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
