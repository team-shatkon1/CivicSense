import {
  ACTIVE_ISSUE_STATUSES,
  WEATHER_SCENARIO_CONFIG,
  calculateDynamicPriority,
  type WeatherScenario,
} from '@civicsense/shared';
import { Issue, SystemSettings, WeatherSnapshot } from '../../models/index.js';
import { env } from '../../config/env.js';
import { getSystemScoringConfig } from '../priority/priorityService.js';

export async function getCurrentWeather(scenarioOverride?: WeatherScenario) {
  const settings = await SystemSettings.findOne({ key: 'global' }).lean();
  const activeScenario = scenarioOverride ?? settings?.activeWeatherScenario ?? 'normal';
  const cfg = WEATHER_SCENARIO_CONFIG[activeScenario];

  // Try Open-Meteo live weather if explicitly configured
  if (!scenarioOverride && env.weatherProvider === 'open-meteo') {
    try {
      const { lat, lng } = settings?.cityConfig?.center ?? env.city.center;
      const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4000) });
      if (res.ok) {
        const json = (await res.json()) as {
          current?: {
            temperature_2m: number;
            relative_humidity_2m: number;
            precipitation: number;
            wind_speed_10m: number;
          };
        };
        if (json.current) {
          const mm = json.current.precipitation ?? 0;
          const inferred: WeatherScenario =
            mm >= 45 ? 'extreme' : mm >= 18 ? 'heavy' : mm >= 2 ? 'light' : 'normal';
          return {
            cityName: settings?.cityConfig?.cityName ?? env.city.cityName,
            scenario: inferred,
            source: 'open-meteo' as const,
            isSimulation: false,
            temperatureC: json.current.temperature_2m,
            humidityPct: json.current.relative_humidity_2m,
            rainfallMmPerHr: mm,
            windKmh: json.current.wind_speed_10m,
            conditionLabel: WEATHER_SCENARIO_CONFIG[inferred].label,
            advisory: WEATHER_SCENARIO_CONFIG[inferred].description,
            recordedAt: new Date().toISOString(),
          };
        }
      }
    } catch {
      // Fall back honestly to demo weather snapshot
    }
  }

  const latest = await WeatherSnapshot.findOne({ scenario: activeScenario })
    .sort({ recordedAt: -1 })
    .lean();

  return {
    cityName: settings?.cityConfig?.cityName ?? env.city.cityName,
    scenario: activeScenario,
    source: 'demo_simulation' as const,
    isSimulation: true,
    temperatureC: latest?.temperatureC ?? (activeScenario === 'extreme' ? 23 : activeScenario === 'heavy' ? 24 : 29),
    humidityPct: latest?.humidityPct ?? cfg.humidityPct,
    rainfallMmPerHr: latest?.rainfallMmPerHr ?? cfg.rainfallMmPerHr,
    windKmh: latest?.windKmh ?? cfg.windKmh,
    conditionLabel: cfg.label,
    advisory: cfg.description,
    recordedAt: latest?.recordedAt ?? new Date().toISOString(),
    labelNote: 'Simulated weather scenario (no live weather API key required)',
  };
}

/**
 * Isolated Monsoon Simulation:
 * Recalculates priority scores and corridor impacts WITHOUT mutating operational Issue records.
 */
export async function simulateMonsoonScenario(scenario: WeatherScenario, wardId?: string) {
  const scoring = await getSystemScoringConfig();
  const query: Record<string, unknown> = { status: { $in: ACTIVE_ISSUE_STATUSES } };
  if (wardId) query.wardId = wardId;

  const issues = await Issue.find(query)
    .select(
      'complaintId title category severity uniqueSupportCount priorityScore priorityLevel location wardId wardName address nearestEssentialService emergencyCorridorImpact estimatedPopulationAffected recurrenceInformation electricalHazardFlag description status'
    )
    .lean();

  const beforeCounts = { critical: 0, high: 0, medium: 0, low: 0 };
  const afterCounts = { critical: 0, high: 0, medium: 0, low: 0 };

  const simulatedIssues = issues.map((issue) => {
    const baseline = calculateDynamicPriority({
      severity: issue.severity,
      uniqueSupportCount: issue.uniqueSupportCount,
      category: issue.category,
      title: issue.title,
      description: issue.description,
      electricalHazardFlag: issue.electricalHazardFlag,
      estimatedPopulationAffected: issue.estimatedPopulationAffected ?? null,
      populationDataAvailable: issue.estimatedPopulationAffected != null,
      nearestEssentialServiceMeters: issue.nearestEssentialService?.distanceMeters ?? null,
      nearestEssentialServiceType: issue.nearestEssentialService?.type,
      nearestEssentialServiceName: issue.nearestEssentialService?.name,
      weatherScenario: 'normal',
      nearbyRecurringCount: issue.recurrenceInformation?.nearbyCount90d ?? 0,
      weights: scoring.weights,
      safetyOverrideEnabled: scoring.safetyOverrideEnabled,
      safetyOverrideFloor: scoring.safetyOverrideFloor,
    });

    const projected = calculateDynamicPriority({
      severity: issue.severity,
      uniqueSupportCount: issue.uniqueSupportCount,
      category: issue.category,
      title: issue.title,
      description: issue.description,
      electricalHazardFlag: issue.electricalHazardFlag,
      estimatedPopulationAffected: issue.estimatedPopulationAffected ?? null,
      populationDataAvailable: issue.estimatedPopulationAffected != null,
      nearestEssentialServiceMeters: issue.nearestEssentialService?.distanceMeters ?? null,
      nearestEssentialServiceType: issue.nearestEssentialService?.type,
      nearestEssentialServiceName: issue.nearestEssentialService?.name,
      weatherScenario: scenario,
      nearbyRecurringCount: issue.recurrenceInformation?.nearbyCount90d ?? 0,
      weights: scoring.weights,
      safetyOverrideEnabled: scoring.safetyOverrideEnabled,
      safetyOverrideFloor: scoring.safetyOverrideFloor,
    });

    beforeCounts[baseline.level] += 1;
    afterCounts[projected.level] += 1;

    return {
      issueId: String(issue._id),
      complaintId: issue.complaintId,
      title: issue.title,
      category: issue.category,
      wardName: issue.wardName,
      address: issue.address,
      status: issue.status,
      coordinates: issue.location.coordinates,
      beforeScore: baseline.score,
      beforeLevel: baseline.level,
      afterScore: projected.score,
      afterLevel: projected.level,
      delta: projected.score - baseline.score,
      becameCritical: baseline.level !== 'critical' && projected.level === 'critical',
      corridorAffected: Boolean(issue.emergencyCorridorImpact?.isAffected),
      corridorName: issue.emergencyCorridorImpact?.corridorName,
      weatherFactorAfter: projected.factors.weatherExposure,
      plainLanguageSummary: projected.plainLanguageSummary,
    };
  });

  const newCriticalIssues = simulatedIssues
    .filter((i) => i.becameCritical)
    .sort((a, b) => b.delta - a.delta);

  const affectedCorridorsMap = new Map<
    string,
    { corridorName: string; issueCount: number; criticalCount: number; maxScore: number }
  >();
  for (const item of simulatedIssues) {
    if (!item.corridorAffected || !item.corridorName) continue;
    const prev = affectedCorridorsMap.get(item.corridorName) ?? {
      corridorName: item.corridorName,
      issueCount: 0,
      criticalCount: 0,
      maxScore: 0,
    };
    prev.issueCount += 1;
    if (item.afterLevel === 'critical') prev.criticalCount += 1;
    prev.maxScore = Math.max(prev.maxScore, item.afterScore);
    affectedCorridorsMap.set(item.corridorName, prev);
  }

  const inspectionLocations = simulatedIssues
    .filter(
      (i) =>
        (i.delta >= 5 || i.afterLevel === 'critical') &&
        ['drainage_blockage', 'waterlogging', 'open_manhole', 'pothole', 'fallen_tree'].includes(i.category)
    )
    .sort((a, b) => b.afterScore - a.afterScore)
    .slice(0, 12);

  return {
    isSimulation: true,
    isolationNote:
      'Simulation is isolated from live operational database records unless an authorized officer explicitly creates a preventive task.',
    scenario,
    weather: WEATHER_SCENARIO_CONFIG[scenario],
    totalActiveEvaluated: simulatedIssues.length,
    comparison: {
      before: beforeCounts,
      after: afterCounts,
      newCriticalCount: newCriticalIssues.length,
      escalatedCount: simulatedIssues.filter((i) => i.afterLevel !== i.beforeLevel && i.delta > 0).length,
      averageDelta:
        simulatedIssues.length > 0
          ? Math.round(
              (simulatedIssues.reduce((acc, cur) => acc + cur.delta, 0) / simulatedIssues.length) * 10
            ) / 10
          : 0,
    },
    newCriticalIssues,
    affectedCorridors: Array.from(affectedCorridorsMap.values()),
    inspectionLocations,
    allSimulated: simulatedIssues.sort((a, b) => b.afterScore - a.afterScore),
  };
}
