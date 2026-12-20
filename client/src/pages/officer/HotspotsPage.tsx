import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, GitBranch, PlusCircle, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/services/api';
import { Button, DemoBadge, PageHeader, PriorityBadge, Skeleton } from '@/components/ui/primitives';
import { formatCategory } from '@/utils/format';

interface Chain {
  chainId: string;
  ruleLabel: string;
  wardName: string;
  locality: string;
  confidenceLabel: string;
  explanation: string;
  recommendation: string;
  nodes: Array<{
    issueId: string;
    complaintId: string;
    title: string;
    category: string;
    priorityScore: number;
    distanceFromUpstreamMeters: number;
    stage: string;
  }>;
}

export function HotspotsPage() {
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: ['hotspots'],
    queryFn: () =>
      api.get<{
        recurringHotspots: Array<{ _id: string; complaintId: string; title: string; wardName?: string; category: string; priorityScore: number; priorityLevel: 'critical' | 'high' | 'medium' | 'low'; recurrenceInformation?: { nearbyCount90d: number } }>;
        rootCauseChains: { disclaimer: string; chains: Chain[] };
        emergencyCorridorRisks: Array<{ _id: string; complaintId: string; title: string; emergencyCorridorImpact?: { corridorName: string; distanceMeters: number } }>;
      }>('/hotspots'),
  });

  const combinedTaskMut = useMutation({
    mutationFn: (c: Chain) =>
      api.post('/preventive-tasks', {
        title: `Combined inspection: ${c.ruleLabel} (${c.wardName})`,
        description: `${c.recommendation} Related complaints: ${c.nodes.map((n) => n.complaintId).join(', ')}.`,
        relatedIssueIds: c.nodes.map((n) => n.issueId),
        address: `${c.locality}, ${c.wardName}, Pune`,
        riskScore: Math.max(...c.nodes.map((n) => n.priorityScore)),
        sourceType: 'root_cause',
      }),
    onSuccess: () => {
      toast.success('Combined root-cause inspection task created.');
      qc.invalidateQueries({ queryKey: ['preventive-tasks'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  if (isLoading || !data?.data) return <Skeleton className="h-96" />;
  const { rootCauseChains, recurringHotspots, emergencyCorridorRisks } = data.data;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Spatial & Temporal Analysis"
        title="Hotspots & Root-Cause Intelligence"
        description="Detects recurring clusters and possible contributing relationships across municipal categories."
        actions={<DemoBadge label="Inspection Required — Not Proven Causation" />}
      />

      <div className="rounded-md border border-border bg-surface-muted px-3.5 py-2 text-[12px] text-text-secondary">
        {rootCauseChains.disclaimer}
      </div>

      {/* Interactive Root-Cause Relationship Chains */}
      <section className="space-y-3">
        <h2 className="flex items-center gap-2 font-heading text-[18px] font-bold text-text-primary">
          <GitBranch className="h-4.5 w-4.5 text-brand" /> Possible Contributing Factor Chains
        </h2>
        <div className="space-y-4">
          {rootCauseChains.chains.map((chain) => (
            <div key={chain.chainId} className="rounded-xl border border-border bg-surface p-5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <span className="text-[11.5px] font-semibold uppercase tracking-wide text-brand">{chain.wardName} · {chain.confidenceLabel}</span>
                  <h3 className="text-[16px] font-bold text-text-primary">{chain.ruleLabel}</h3>
                </div>
                <Button size="xs" onClick={() => combinedTaskMut.mutate(chain)}>
                  <PlusCircle className="h-3.5 w-3.5" /> Create Combined Inspection Task
                </Button>
              </div>

              {/* Visual Flow Diagram */}
              <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-stretch">
                {chain.nodes.map((node, idx) => (
                  <div key={node.issueId} className="flex flex-1 items-center gap-2">
                    <Link
                      to={`/officer/complaints/${node.issueId}`}
                      className="flex-1 rounded-lg border border-border bg-bg p-3 transition-colors hover:border-brand"
                    >
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="mono-id font-semibold text-brand">{node.complaintId}</span>
                        <span className="text-text-secondary">
                          {idx === 0 ? 'Upstream' : `${node.distanceFromUpstreamMeters}m away`}
                        </span>
                      </div>
                      <div className="mt-1 text-[12px] font-semibold text-text-primary">{formatCategory(node.category)}</div>
                      <p className="mt-0.5 line-clamp-2 text-[11.5px] text-text-secondary">{node.title}</p>
                    </Link>
                    {idx < chain.nodes.length - 1 && (
                      <ArrowRight className="hidden h-4 w-4 shrink-0 text-text-secondary md:block" />
                    )}
                  </div>
                ))}
              </div>

              <p className="mt-3 text-[12.5px] text-text-secondary">{chain.explanation}</p>
              <p className="mt-1 text-[12.5px] font-medium text-text-primary">Recommended: {chain.recommendation}</p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        {/* Recurring Hotspots */}
        <div className="rounded-xl border border-border bg-surface">
          <div className="border-b border-border px-4 py-3 font-semibold text-text-primary">
            Recurring Failure Locations (90d)
          </div>
          <div className="divide-y divide-border">
            {recurringHotspots.slice(0, 8).map((h) => (
              <Link key={h._id} to={`/officer/complaints/${h._id}`} className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-surface-muted/40">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="mono-id text-[11px] font-semibold text-brand">{h.complaintId}</span>
                    <PriorityBadge level={h.priorityLevel} score={h.priorityScore} showScore />
                  </div>
                  <p className="truncate text-[13px] font-medium text-text-primary">{h.title}</p>
                  <p className="text-[11.5px] text-text-secondary">{h.wardName} · {h.recurrenceInformation?.nearbyCount90d ?? 0} related nearby</p>
                </div>
              </Link>
            ))}
          </div>
        </div>

        {/* Emergency Corridor Risks */}
        <div className="rounded-xl border border-border bg-surface">
          <div className="flex items-center gap-2 border-b border-border px-4 py-3 font-semibold text-text-primary">
            <ShieldAlert className="h-4 w-4 text-[#DC2626]" /> Emergency Corridor Proximity Risks
          </div>
          <div className="divide-y divide-border">
            {emergencyCorridorRisks.slice(0, 8).map((r) => (
              <Link key={r._id} to={`/officer/complaints/${r._id}`} className="block px-4 py-3 hover:bg-surface-muted/40">
                <span className="mono-id text-[11px] font-semibold text-brand">{r.complaintId}</span>
                <p className="text-[13px] font-medium text-text-primary">{r.title}</p>
                <p className="text-[11.5px] text-text-secondary">
                  {r.emergencyCorridorImpact?.corridorName} · ~{r.emergencyCorridorImpact?.distanceMeters}m from route
                </p>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
