import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Camera,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  Sparkles,
  TrendingUp,
} from 'lucide-react';
import { api } from '@/services/api';
import { useAuth, getHomePathForRole } from '@/hooks/useAuth';
import { CivicMap, type MapIssueItem, type MapWardItem, type MapAssetItem } from '@/components/maps/CivicMap';
import { BeforeAfterSlider } from '@/components/ui/BeforeAfterSlider';
import { Button, DemoBadge, PriorityBadge, Skeleton, StatusBadge } from '@/components/ui/primitives';
import { formatCategory, formatDateShort } from '@/utils/format';

interface OverviewResponse {
  summary: {
    totalIssues: number;
    activeIssues: number;
    criticalIssues: number;
    resolvedIssues: number;
    resolutionRate: number;
    medianResolutionHours: number | null;
    cityWardHealthAverage: number;
  };
  wardHealth: {
    cityAverage: number;
    wards: Array<{
      wardId: string;
      name: string;
      zone: string;
      healthScore: number;
      activeIssues: number;
      resolvedIssues: number;
      criticalActive: number;
    }>;
  };
  recentResolved: Array<{
    _id: string;
    complaintId: string;
    title: string;
    category: string;
    wardName?: string;
    resolvedAt?: string;
    images?: Array<{ url: string }>;
  }>;
  beforeAfterShowcases: Array<{
    evidenceId: string;
    issue: { complaintId: string; title: string; wardName?: string; category: string };
    beforeImageUrl: string;
    afterImageUrl: string;
    workNotes: string;
  }>;
}

export function LandingPage() {
  const { t } = useTranslation();
  const { user, demoLogin } = useAuth();
  const navigate = useNavigate();
  const [selectedIssue, setSelectedIssue] = useState<MapIssueItem | null>(null);
  const [demoLoading, setDemoLoading] = useState(false);

  const { data: overviewRes, isLoading: statsLoading } = useQuery({
    queryKey: ['analytics', 'overview', 'public'],
    queryFn: () => api.get<OverviewResponse>('/analytics/overview'),
  });

  const { data: issuesRes } = useQuery({
    queryKey: ['issues', 'landing-preview'],
    queryFn: () => api.get<MapIssueItem[]>('/issues?limit=60&sort=priority'),
  });

  const { data: wardsRes } = useQuery({
    queryKey: ['wards'],
    queryFn: () => api.get<MapWardItem[]>('/wards'),
  });

  const { data: assetsRes } = useQuery({
    queryKey: ['assets'],
    queryFn: () => api.get<MapAssetItem[]>('/assets'),
  });

  const overview = overviewRes?.data;
  const issues = issuesRes?.data ?? [];
  const activePreview = selectedIssue ?? issues[0] ?? null;

  const openDemo = async () => {
    setDemoLoading(true);
    try {
      const u = await demoLogin('officer');
      navigate(getHomePathForRole(u.role));
    } catch {
      navigate('/login');
    } finally {
      setDemoLoading(false);
    }
  };

  return (
    <div className="bg-bg">
      {/* ── Balanced Two-Column Map-First Hero ─────────────────────────── */}
      <section className="border-b border-border bg-surface">
        <div className="mx-auto grid max-w-[1400px] grid-cols-1 gap-8 px-4 py-10 sm:px-6 lg:grid-cols-12 lg:items-center lg:py-14">
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className="lg:col-span-5"
          >
            <DemoBadge label={t('hero.demoBadge')} className="mb-4" />
            <h1 className="font-heading text-[34px] font-extrabold leading-[1.12] tracking-[-0.03em] text-text-primary sm:text-[42px]">
              {t('hero.title')}
            </h1>
            <p className="mt-4 max-w-lg text-[15.5px] leading-relaxed text-text-secondary">
              {t('hero.subtitle')}
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link to={user ? '/citizen/report' : '/login?next=/citizen/report'}>
                <Button size="lg">
                  {t('hero.primaryCta')}
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </Link>
              <Link to="/explore">
                <Button size="lg" variant="secondary">
                  {t('hero.secondaryCta')}
                </Button>
              </Link>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border pt-5 text-[12.5px] text-text-secondary">
              <span className="inline-flex items-center gap-1.5">
                <ShieldCheck className="h-4 w-4 text-brand" />
                Explainable impact priority
              </span>
              <button
                type="button"
                onClick={openDemo}
                disabled={demoLoading}
                className="inline-flex items-center gap-1.5 font-medium text-brand hover:underline"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {demoLoading ? 'Opening Officer Command Center...' : 'Explore Hackathon Demo'}
              </button>
            </div>
          </motion.div>

          <div className="lg:col-span-7">
            <div className="relative overflow-hidden rounded-xl border border-border bg-surface-muted shadow-sm">
              <CivicMap
                issues={issues}
                wards={wardsRes?.data ?? []}
                assets={assetsRes?.data ?? []}
                selectedIssueId={activePreview?._id}
                onSelectIssue={setSelectedIssue}
                autoFlyOnSelected={false}
                showCorridors
                showAssets
                height="440px"
                zoom={12}
                showLegend
              />
              {activePreview && (
                <div className="absolute right-3 bottom-8 z-[400] hidden w-64 rounded-lg border border-border bg-surface/97 p-3 shadow-panel backdrop-blur-sm sm:block">
                  <div className="flex items-center justify-between gap-2">
                    <span className="mono-id text-[10.5px] font-semibold text-brand">
                      {activePreview.complaintId}
                    </span>
                    <PriorityBadge level={activePreview.priorityLevel} score={activePreview.priorityScore} showScore />
                  </div>
                  <p className="mt-1 line-clamp-2 text-[13px] font-semibold leading-snug text-text-primary">
                    {activePreview.title}
                  </p>
                  <div className="mt-2 flex items-center justify-between text-[11.5px] text-text-secondary">
                    <span>{activePreview.wardName ?? 'Pune'}</span>
                    <Link
                      to={`/track?id=${activePreview.complaintId}`}
                      className="font-medium text-brand hover:underline"
                    >
                      Track issue →
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── Live Database-Backed Metrics Strip ─────────────────────────── */}
      <section className="border-b border-border bg-bg">
        <div className="mx-auto grid max-w-[1400px] grid-cols-2 divide-y divide-border sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          {[
            {
              label: 'Issues Tracked (90d)',
              value: overview?.summary.totalIssues,
              sub: 'From MongoDB records',
            },
            {
              label: 'Verified Resolved',
              value: overview?.summary.resolvedIssues,
              sub: `${overview?.summary.resolutionRate ?? 0}% resolution rate`,
            },
            {
              label: 'Median Resolution',
              value:
                overview?.summary.medianResolutionHours != null
                  ? `${overview.summary.medianResolutionHours}h`
                  : '—',
              sub: 'Prototype SLA dataset',
            },
            {
              label: 'Avg. Ward Health',
              value: overview?.summary.cityWardHealthAverage != null ? `${overview.summary.cityWardHealthAverage}/100` : '—',
              sub: 'Weighted 6-factor score',
            },
          ].map((stat) => (
            <div key={stat.label} className="px-5 py-6 sm:px-6">
              <div className="text-[12px] font-medium text-text-secondary">{stat.label}</div>
              {statsLoading ? (
                <Skeleton className="mt-2 h-8 w-20" />
              ) : (
                <div className="tabular-nums mt-1 font-heading text-[30px] font-bold leading-none text-text-primary">
                  {stat.value ?? '—'}
                </div>
              )}
              <div className="mt-1.5 text-[11.5px] text-text-secondary">{stat.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Before & After Verified Repairs ────────────────────────────── */}
      <section className="mx-auto max-w-[1400px] px-4 py-12 sm:px-6">
        <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-brand">
              Verified Outcomes
            </p>
            <h2 className="font-heading text-[24px] font-bold text-text-primary">
              Before and after municipal repairs
            </h2>
            <p className="mt-1 text-[13.5px] text-text-secondary">
              Drag the slider to inspect human-verified completion evidence submitted by field teams.
            </p>
          </div>
          <Link to="/transparency">
            <Button variant="secondary" size="sm">View Public Dashboard</Button>
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {(overview?.beforeAfterShowcases ?? []).slice(0, 2).map((item) => (
            <div key={item.evidenceId} className="overflow-hidden rounded-lg border border-border bg-surface">
              <BeforeAfterSlider beforeUrl={item.beforeImageUrl} afterUrl={item.afterImageUrl} />
              <div className="p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="mono-id text-[11.5px] font-semibold text-brand">
                    {item.issue.complaintId}
                  </span>
                  <span className="text-[12px] text-text-secondary">
                    {item.issue.wardName} · {formatCategory(item.issue.category)}
                  </span>
                </div>
                <h3 className="mt-1 text-[15px] font-semibold text-text-primary">
                  {item.issue.title}
                </h3>
                <p className="mt-1 text-[12.5px] text-text-secondary">{item.workNotes}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* ── Three-Step Reporting Explanation ───────────────────────────── */}
      <section className="border-y border-border bg-surface">
        <div className="mx-auto max-w-[1400px] px-4 py-12 sm:px-6">
          <div className="mb-8 max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.08em] text-brand">
              How CivicSense Works
            </p>
            <h2 className="font-heading text-[24px] font-bold text-text-primary">
              From street report to verified repair in three steps
            </h2>
          </div>
          <div className="grid grid-cols-1 divide-y divide-border md:grid-cols-3 md:divide-x md:divide-y-0">
            {[
              {
                step: '01',
                icon: Camera,
                title: 'Capture & classify',
                text: 'Upload or snap a street photo. AI suggests the category and hazards while keeping every field editable by the citizen.',
              },
              {
                step: '02',
                icon: MapPin,
                title: 'Deduplicate & prioritize',
                text: 'Geospatial checks detect nearby duplicates so citizens support one issue. Dynamic scoring ranks impact near hospitals and corridors.',
              },
              {
                step: '03',
                icon: CheckCircle2,
                title: 'Repair & human verification',
                text: 'Field workers submit completion photos. Officers visually inspect before-and-after evidence before approving resolution.',
              },
            ].map((s) => {
              const Icon = s.icon;
              return (
                <div key={s.step} className="py-5 md:px-6 md:first:pl-0 md:last:pr-0">
                  <div className="flex items-center gap-2.5">
                    <span className="mono-id text-[12px] font-semibold text-brand">{s.step}</span>
                    <Icon className="h-4 w-4 text-text-secondary" />
                  </div>
                  <h3 className="mt-2.5 text-[16px] font-semibold text-text-primary">{s.title}</h3>
                  <p className="mt-1.5 text-[13.5px] leading-relaxed text-text-secondary">{s.text}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* ── Ward Performance & Recent Resolved ─────────────────────────── */}
      <section className="mx-auto grid max-w-[1400px] grid-cols-1 gap-8 px-4 py-12 sm:px-6 lg:grid-cols-12">
        <div className="lg:col-span-7">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-heading text-[20px] font-bold text-text-primary">
                Ward Performance Overview
              </h2>
              <p className="text-[13px] text-text-secondary">
                Calculated from resolution rate, SLA compliance, recurrence, and citizen ratings.
              </p>
            </div>
            <TrendingUp className="h-4 w-4 text-text-secondary" />
          </div>
          <div className="overflow-x-auto rounded-lg border border-border bg-surface">
            <table className="w-full text-left text-[13px]">
              <thead className="border-b border-border bg-surface-muted/70 text-[11.5px] uppercase tracking-wide text-text-secondary">
                <tr>
                  <th className="px-3.5 py-2.5 font-semibold">Ward</th>
                  <th className="px-3.5 py-2.5 font-semibold">Zone</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Active</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Resolved</th>
                  <th className="px-3.5 py-2.5 text-right font-semibold">Health Score</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {(overview?.wardHealth.wards ?? []).slice(0, 6).map((w) => (
                  <tr key={w.wardId} className="hover:bg-surface-muted/40">
                    <td className="px-3.5 py-2.5 font-medium text-text-primary">{w.name}</td>
                    <td className="px-3.5 py-2.5 text-text-secondary">{w.zone}</td>
                    <td className="tabular-nums px-3.5 py-2.5 text-right text-text-primary">{w.activeIssues}</td>
                    <td className="tabular-nums px-3.5 py-2.5 text-right text-text-secondary">{w.resolvedIssues}</td>
                    <td className="px-3.5 py-2.5 text-right">
                      <span className="inline-flex items-center gap-2">
                        <span className="hidden h-1.5 w-16 overflow-hidden rounded-full bg-surface-muted sm:inline-block">
                          <span
                            className="block h-full rounded-full"
                            style={{
                              width: `${w.healthScore}%`,
                              background: w.healthScore >= 72 ? '#0D9488' : w.healthScore >= 58 ? '#CA8A04' : '#DC2626',
                            }}
                          />
                        </span>
                        <span className="mono-id font-semibold text-text-primary">{w.healthScore}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h2 className="font-heading text-[20px] font-bold text-text-primary">
                Recently Resolved
              </h2>
              <p className="text-[13px] text-text-secondary">
                Privacy-safe public feed of verified repairs.
              </p>
            </div>
            <Link to="/track" className="text-[12.5px] font-medium text-brand hover:underline">
              Track ID →
            </Link>
          </div>
          <div className="divide-y divide-border rounded-lg border border-border bg-surface">
            {(overview?.recentResolved ?? []).slice(0, 5).map((r) => (
              <Link
                key={r._id}
                to={`/track?id=${r.complaintId}`}
                className="flex items-start justify-between gap-3 p-3.5 transition-colors hover:bg-surface-muted/50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="mono-id text-[11px] font-semibold text-brand">{r.complaintId}</span>
                    <StatusBadge status="resolved" />
                  </div>
                  <p className="mt-1 truncate text-[13.5px] font-medium text-text-primary">{r.title}</p>
                  <p className="mt-0.5 text-[11.5px] text-text-secondary">
                    {r.wardName} · {formatDateShort(r.resolvedAt)}
                  </p>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
