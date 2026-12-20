import { ShieldAlert, Info } from 'lucide-react';
import { Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { PriorityBreakdown } from '@civicsense/shared';
import { PriorityBadge } from './primitives';

interface HistoryPoint {
  previousScore: number;
  newScore: number;
  reason: string;
  createdAt: string;
}

export function PriorityBreakdownPanel({
  breakdown,
  history = [],
  compact = false,
}: {
  breakdown?: PriorityBreakdown;
  history?: HistoryPoint[];
  compact?: boolean;
}) {
  if (!breakdown) return null;

  const rows = [
    { label: 'Severity', factor: breakdown.factors.severity },
    { label: 'Citizen reports', factor: breakdown.factors.reportVolume },
    { label: 'Population impact', factor: breakdown.factors.populationImpact },
    { label: 'Essential services', factor: breakdown.factors.essentialServiceProximity },
    { label: 'Weather exposure', factor: breakdown.factors.weatherExposure },
    { label: 'Recurring failures', factor: breakdown.factors.recurrence },
  ];

  return (
    <div className="space-y-3 rounded-lg border border-border bg-surface p-3.5">
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-[0.06em] text-text-secondary">
            Why this priority?
          </p>
          <div className="mt-1 flex items-center gap-2">
            <span className="tabular-nums font-heading text-[24px] font-bold leading-none text-text-primary">
              {breakdown.score}
              <span className="text-[13px] font-normal text-text-secondary">/100</span>
            </span>
            <PriorityBadge level={breakdown.level} />
          </div>
        </div>
        <span className="text-[11px] text-text-secondary">Deterministic formula</span>
      </div>

      {breakdown.safetyOverrideApplied && (
        <div className="flex items-start gap-2 rounded-md border border-red-200 bg-red-50 px-2.5 py-2 text-[12px] text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200">
          <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>{breakdown.safetyOverrideReason}</span>
        </div>
      )}

      {breakdown.isManualOverride && (
        <div className="flex items-start gap-2 rounded-md border border-blue-200 bg-blue-50 px-2.5 py-2 text-[12px] text-blue-800 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-200">
          <Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          <span>Officer manual override: {breakdown.manualOverrideReason}</span>
        </div>
      )}

      <p className="text-[12.5px] leading-snug text-text-primary">{breakdown.plainLanguageSummary}</p>

      <div className="space-y-2 border-t border-border pt-2.5">
        {rows.map(({ label, factor }) => {
          const maxPts = Math.round(factor.weight * 100);
          const pct = maxPts > 0 ? Math.min(100, (factor.weighted / maxPts) * 100) : 0;
          return (
            <div key={label} className="space-y-1">
              <div className="flex items-center justify-between text-[12px]">
                <span className="font-medium text-text-primary">{label}</span>
                <span className="mono-id text-text-secondary">
                  {factor.weighted.toFixed(1)}/{maxPts}
                </span>
              </div>
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-muted">
                <div
                  className="h-full rounded-full bg-brand transition-all duration-200"
                  style={{ width: `${pct}%` }}
                />
              </div>
              {!compact && (
                <p className="text-[11px] text-text-secondary">{factor.explanation}</p>
              )}
            </div>
          );
        })}
      </div>

      {!compact && breakdown.dataQualityNotes?.length > 0 && (
        <div className="rounded-md bg-surface-muted px-2.5 py-2 text-[11px] text-text-secondary">
          {breakdown.dataQualityNotes.join(' ')}
        </div>
      )}

      {!compact && history.length > 1 && (
        <div className="border-t border-border pt-2.5">
          <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-[0.05em] text-text-secondary">
            Priority History
          </p>
          <div className="h-24 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={history.map((h, i) => ({
                  step: i + 1,
                  score: h.newScore,
                  reason: h.reason,
                }))}
              >
                <XAxis dataKey="step" hide />
                <YAxis domain={[0, 100]} hide />
                <Tooltip
                  contentStyle={{
                    fontSize: '12px',
                    borderRadius: '6px',
                    border: '1px solid var(--color-border)',
                    background: 'var(--color-surface)',
                  }}
                />
                <Line
                  type="monotone"
                  dataKey="score"
                  stroke="#0F766E"
                  strokeWidth={2}
                  dot={{ r: 3, fill: '#0F766E' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}
    </div>
  );
}
