import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CloudRain, ShieldAlert, Wrench } from 'lucide-react';
import { toast } from 'sonner';
import { WEATHER_SCENARIO_CONFIG, type PriorityLevel, type WeatherScenario } from '@civicsense/shared';
import { api } from '@/services/api';
import { useAppStore } from '@/store/useAppStore';
import { CivicMap, type MapAssetItem, type MapIssueItem, type MapWardItem } from '@/components/maps/CivicMap';
import { Button, DemoBadge, MetricTile, PageHeader, PriorityBadge, Skeleton } from '@/components/ui/primitives';
import { formatCategory } from '@/utils/format';

interface SimResponse {
  isSimulation: boolean;
  isolationNote: string;
  scenario: WeatherScenario;
  weather: { label: string; rainfallMmPerHr: number; humidityPct: number; windKmh: number; description: string };
  comparison: {
    before: Record<PriorityLevel, number>;
    after: Record<PriorityLevel, number>;
    newCriticalCount: number;
    escalatedCount: number;
    averageDelta: number;
  };
  newCriticalIssues: Array<{
    issueId: string;
    complaintId: string;
    title: string;
    category: string;
    wardName?: string;
    address: string;
    beforeScore: number;
    afterScore: number;
    delta: number;
    corridorAffected: boolean;
    coordinates: [number, number];
  }>;
  affectedCorridors: Array<{ corridorName: string; issueCount: number; criticalCount: number; maxScore: number }>;
  allSimulated: Array<{
    issueId: string;
    complaintId: string;
    title: string;
    category: string;
    status: string;
    wardName?: string;
    afterLevel: PriorityLevel;
    afterScore: number;
    coordinates: [number, number];
    corridorAffected: boolean;
    corridorName?: string;
  }>;
}

export function MonsoonModePage() {
  const qc = useQueryClient();
  const { monsoonScenario, setMonsoonScenario } = useAppStore();
  const [scenario, setScenario] = useState<WeatherScenario>(monsoonScenario === 'normal' ? 'heavy' : monsoonScenario);

  const { data: simRes, isLoading } = useQuery({
    queryKey: ['monsoon-page', scenario],
    queryFn: () => api.post<SimResponse>('/monsoon/simulate', { scenario }),
  });
  const { data: wardsRes } = useQuery({ queryKey: ['wards'], queryFn: () => api.get<MapWardItem[]>('/wards') });
  const { data: assetsRes } = useQuery({ queryKey: ['assets'], queryFn: () => api.get<MapAssetItem[]>('/assets') });

  const createTaskMut = useMutation({
    mutationFn: (issue: SimResponse['newCriticalIssues'][number]) =>
      api.post('/preventive-tasks', {
        title: `Monsoon readiness: ${issue.title.slice(0, 70)}`,
        description: `Created from ${WEATHER_SCENARIO_CONFIG[scenario].label} simulation (${issue.beforeScore} → ${issue.afterScore}/100).`,
        category: issue.category,
        riskScore: issue.afterScore,
        relatedIssueIds: [issue.issueId],
        lng: issue.coordinates[0],
        lat: issue.coordinates[1],
        address: issue.address,
        sourceType: 'monsoon_sim',
      }),
    onSuccess: () => {
      toast.success('Preventive inspection task created in MongoDB.');
      qc.invalidateQueries({ queryKey: ['preventive-tasks'] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const sim = simRes?.data;
  const mapIssues: MapIssueItem[] = (sim?.allSimulated ?? []).map((s) => ({
    _id: s.issueId,
    complaintId: s.complaintId,
    title: s.title,
    category: s.category as MapIssueItem['category'],
    status: s.status as MapIssueItem['status'],
    priorityLevel: s.afterLevel,
    priorityScore: s.afterScore,
    wardName: s.wardName,
    location: { type: 'Point', coordinates: s.coordinates },
    emergencyCorridorImpact: s.corridorAffected ? { corridorName: s.corridorName ?? '', isAffected: true, distanceMeters: 0 } : undefined,
  }));

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Scenario Simulation"
        title="Monsoon Intelligence Mode"
        description="Stress-test Pune's active issues, drainage trunks, and emergency corridors across rainfall intensity scenarios."
        actions={<DemoBadge label="Isolated Simulation — DB Untouched" />}
      />

      {/* Scenario Switcher */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {(['normal', 'light', 'heavy', 'extreme'] as WeatherScenario[]).map((sc) => {
          const cfg = WEATHER_SCENARIO_CONFIG[sc];
          const active = scenario === sc;
          return (
            <button
              key={sc}
              type="button"
              onClick={() => {
                setScenario(sc);
                setMonsoonScenario(sc);
              }}
              className={`rounded-lg border p-3.5 text-left transition-colors ${
                active
                  ? 'border-[#2563EB] bg-blue-50/70 dark:bg-blue-950/40'
                  : 'border-border bg-surface hover:bg-surface-muted/50'
              }`}
            >
              <div className="flex items-center justify-between">
                <CloudRain className={`h-4 w-4 ${active ? 'text-[#2563EB]' : 'text-text-secondary'}`} />
                <span className="mono-id text-[12px] font-bold text-text-primary">{cfg.rainfallMmPerHr} mm/h</span>
              </div>
              <div className="mt-2 text-[13.5px] font-semibold text-text-primary">{cfg.label}</div>
              <p className="mt-0.5 line-clamp-2 text-[11.5px] text-text-secondary">{cfg.description}</p>
            </button>
          );
        })}
      </div>

      {isLoading || !sim ? (
        <Skeleton className="h-96" />
      ) : (
        <div className="space-y-5">
          {/* Before / After Comparison Strip */}
          <div className="grid grid-cols-2 divide-y divide-border overflow-hidden rounded-lg border border-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
            <MetricTile
              label="Critical (Before → After)"
              value={`${sim.comparison.before.critical} → ${sim.comparison.after.critical}`}
              sublabel={`+${sim.comparison.newCriticalCount} new critical`}
              accent="critical"
            />
            <MetricTile label="Escalated Priority Band" value={sim.comparison.escalatedCount} sublabel="Moved up severity tier" accent="high" />
            <MetricTile label="Avg. Score Shift" value={`+${sim.comparison.averageDelta}`} sublabel="Weather-weighted formula" accent="blue" />
            <MetricTile label="Corridors Threatened" value={sim.affectedCorridors.length} sublabel="Within 160m buffer" accent="brand" />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <div className="overflow-hidden rounded-xl border border-border bg-surface lg:col-span-7">
              <CivicMap
                issues={mapIssues}
                wards={wardsRes?.data ?? []}
                assets={assetsRes?.data ?? []}
                showWards
                showCorridors
                showMonsoonZones={scenario !== 'normal'}
                showAssets
                height="440px"
              />
            </div>

            <div className="space-y-4 lg:col-span-5">
              {/* Affected Emergency Corridors */}
              <div className="rounded-xl border border-border bg-surface p-4">
                <h2 className="mb-2.5 flex items-center gap-1.5 text-[14.5px] font-semibold text-text-primary">
                  <ShieldAlert className="h-4 w-4 text-[#DC2626]" /> Vulnerable Emergency Corridors
                </h2>
                <div className="space-y-2">
                  {sim.affectedCorridors.length === 0 ? (
                    <p className="text-[12.5px] text-text-secondary">No corridor obstructions projected.</p>
                  ) : (
                    sim.affectedCorridors.map((c) => (
                      <div key={c.corridorName} className="rounded-md border border-border bg-bg p-3 text-[12.5px]">
                        <div className="font-semibold text-text-primary">{c.corridorName}</div>
                        <div className="mt-1 flex justify-between text-text-secondary">
                          <span>{c.issueCount} nearby issues ({c.criticalCount} critical)</span>
                          <span className="mono-id font-semibold text-[#DC2626]">Max {c.maxScore}</span>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Newly Critical Issues */}
              <div className="rounded-xl border border-border bg-surface">
                <div className="border-b border-border px-4 py-2.5 text-[14px] font-semibold text-text-primary">
                  Newly Critical Under {sim.weather.label} ({sim.newCriticalIssues.length})
                </div>
                <div className="max-h-64 divide-y divide-border overflow-y-auto">
                  {sim.newCriticalIssues.length === 0 ? (
                    <div className="p-4 text-[12.5px] text-text-secondary">No additional issues cross Critical threshold at this rainfall level.</div>
                  ) : (
                    sim.newCriticalIssues.map((i) => (
                      <div key={i.issueId} className="p-3">
                        <div className="flex items-center justify-between gap-2">
                          <span className="mono-id text-[11px] font-semibold text-brand">{i.complaintId}</span>
                          <span className="mono-id text-[11.5px] font-bold text-[#DC2626]">
                            {i.beforeScore} → {i.afterScore} (+{i.delta})
                          </span>
                        </div>
                        <p className="mt-0.5 text-[13px] font-medium text-text-primary">{i.title}</p>
                        <div className="mt-2 flex items-center justify-between gap-2 text-[11.5px] text-text-secondary">
                          <span>{i.wardName} · {formatCategory(i.category)}</span>
                          <Button size="xs" variant="secondary" onClick={() => createTaskMut.mutate(i)}>
                            <Wrench className="h-3 w-3" /> Preventive Task
                          </Button>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          </div>

          <p className="text-[12px] text-text-secondary">{sim.isolationNote}</p>
          <div className="hidden"><PriorityBadge level="critical" /></div>
        </div>
      )}
    </div>
  );
}
