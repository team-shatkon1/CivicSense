import {
  CATEGORY_WEATHER_SENSITIVITY,
  DEFAULT_PRIORITY_WEIGHTS,
  SAFETY_OVERRIDE_CATEGORIES,
  SAFETY_OVERRIDE_KEYWORDS,
  WEATHER_SCENARIO_CONFIG,
} from '../constants/index.js';
import type {
  IssueCategory,
  PriorityBreakdown,
  PriorityLevel,
  PriorityWeights,
  WeatherScenario,
} from '../types/index.js';

export interface PriorityInput {
  severity: number; // 1..5
  uniqueSupportCount: number; // >= 1
  category: IssueCategory;
  title?: string;
  description?: string;
  electricalHazardFlag?: boolean;
  /** Estimated local population density / footfall index 0..100 or raw estimate */
  estimatedPopulationAffected?: number | null;
  populationDataAvailable?: boolean;
  /** Distance in meters to nearest hospital / fire station / school / emergency corridor */
  nearestEssentialServiceMeters?: number | null;
  nearestEssentialServiceType?: string;
  nearestEssentialServiceName?: string;
  weatherScenario?: WeatherScenario;
  /** Optional explicit rainfall mm/hr from live weather API */
  liveRainfallMmPerHr?: number | null;
  /** Count of similar historical failures within 150m in last 90 days */
  nearbyRecurringCount?: number;
  /** Previous manual override if retained */
  manualOverride?: {
    score: number;
    reason: string;
  };
  weights?: PriorityWeights;
  safetyOverrideEnabled?: boolean;
  safetyOverrideFloor?: number;
}

function clamp(n: number, min = 0, max = 100): number {
  if (!Number.isFinite(n)) return min;
  return Math.max(min, Math.min(max, n));
}

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function getPriorityLevel(score: number): PriorityLevel {
  if (score >= 80) return 'critical';
  if (score >= 60) return 'high';
  if (score >= 35) return 'medium';
  return 'low';
}

/**
 * Normalizes severity (1..5) to 0..100 with a steep upward curve so high-severity
 * physical hazards carry meaningful base weight even with 1 report.
 */
export function normalizeSeverity(severity: number): number {
  const s = Math.max(1, Math.min(5, Math.round(severity)));
  const map: Record<number, number> = {
    1: 20,
    2: 40,
    3: 62,
    4: 82,
    5: 98,
  };
  return map[s] ?? 62;
}

/**
 * Diminishing-returns normalization for unique citizen report counts.
 * 1 citizen -> 18, 2 -> 38, 3 -> 52, 5 -> 68, 10 -> 85, 20 -> 96, 30+ -> 100
 * Guarantees report volume alone cannot push an issue to Critical.
 */
export function normalizeReportVolume(uniqueSupportCount: number): number {
  const count = Math.max(1, Math.floor(uniqueSupportCount));
  const raw = (Math.log2(count + 1) / Math.log2(26)) * 100;
  return round1(clamp(raw));
}

/**
 * Normalizes estimated population impact (approximated from ward density & road tier).
 * Returns neutral 40 when contextual data is unavailable, with transparent note.
 */
export function normalizePopulationImpact(
  estimatedPopulationAffected?: number | null,
  dataAvailable = true
): { value: number; note?: string } {
  if (!dataAvailable || estimatedPopulationAffected == null) {
    return {
      value: 40,
      note: 'Population impact defaulted to baseline (40/100) because local footfall estimate is unavailable.',
    };
  }
  const pop = Math.max(0, estimatedPopulationAffected);
  // Logarithmic scale: 100 -> 35, 500 -> 58, 1500 -> 74, 5000 -> 91, 10000+ -> 100
  const val = (Math.log10(pop + 10) - 1) * 33.33;
  return {
    value: round1(clamp(val)),
    note: `Population impact (~${Math.round(pop).toLocaleString()} est. residents/commuters) is an approximation from demonstration ward data.`,
  };
}

/**
 * Normalizes proximity to essential services (hospital, fire station, school, emergency corridor).
 * <= 100m: 100, 250m: 85, 500m: 65, 1000m: 40, 2000m+: 10.
 */
export function normalizeEssentialServiceProximity(
  distanceMeters?: number | null,
  serviceType?: string
): { value: number; note?: string } {
  if (distanceMeters == null || !Number.isFinite(distanceMeters)) {
    return {
      value: 25,
      note: 'Essential service distance unavailable; defaulted to low baseline (25/100).',
    };
  }
  const d = Math.max(0, distanceMeters);
  let base = 10;
  if (d <= 100) base = 100;
  else if (d <= 250) base = 90 - ((d - 100) / 150) * 10;
  else if (d <= 500) base = 80 - ((d - 250) / 250) * 20;
  else if (d <= 1000) base = 60 - ((d - 500) / 500) * 25;
  else if (d <= 2000) base = 35 - ((d - 1000) / 1000) * 20;
  else base = 10;

  const multiplier =
    serviceType === 'hospital' || serviceType === 'emergency_corridor'
      ? 1.0
      : serviceType === 'fire_station'
        ? 0.96
        : serviceType === 'school'
          ? 0.88
          : 0.85;

  return { value: round1(clamp(base * multiplier)) };
}

/**
 * Normalizes weather exposure using category rain sensitivity + active scenario or live rainfall.
 */
export function normalizeWeatherExposure(
  category: IssueCategory,
  scenario: WeatherScenario = 'normal',
  liveRainfallMmPerHr?: number | null
): number {
  const sensitivity = CATEGORY_WEATHER_SENSITIVITY[category] ?? 0.5;
  let baseWeather = WEATHER_SCENARIO_CONFIG[scenario]?.baseExposure ?? 12;

  if (liveRainfallMmPerHr != null && Number.isFinite(liveRainfallMmPerHr)) {
    if (liveRainfallMmPerHr <= 0.2) baseWeather = 12;
    else if (liveRainfallMmPerHr <= 10) baseWeather = 35 + liveRainfallMmPerHr * 2.5;
    else if (liveRainfallMmPerHr <= 40) baseWeather = 60 + ((liveRainfallMmPerHr - 10) / 30) * 28;
    else baseWeather = 88 + Math.min(12, ((liveRainfallMmPerHr - 40) / 30) * 12);
  }

  return round1(clamp(baseWeather * sensitivity));
}

/**
 * Normalizes historical recurrence count within 150m in last 90 days.
 * 0 -> 0, 1 -> 28, 2 -> 50, 3 -> 68, 4 -> 82, 5 -> 92, 6+ -> 100
 */
export function normalizeRecurrence(nearbyRecurringCount = 0): number {
  const n = Math.max(0, Math.floor(nearbyRecurringCount));
  if (n === 0) return 0;
  const map = [0, 28, 50, 68, 82, 92, 100];
  return n < map.length ? map[n] : 100;
}

export function detectSafetyOverride(input: {
  category: IssueCategory;
  title?: string;
  description?: string;
  electricalHazardFlag?: boolean;
}): { triggered: boolean; reason?: string } {
  if (input.electricalHazardFlag) {
    return {
      triggered: true,
      reason: 'Safety override: potential electrical hazard flagged for urgent human review.',
    };
  }
  if (SAFETY_OVERRIDE_CATEGORIES.includes(input.category)) {
    return {
      triggered: true,
      reason: `Safety override: ${input.category.replace(/_/g, ' ')} poses immediate physical danger even with a single report.`,
    };
  }
  const combined = `${input.title ?? ''} ${input.description ?? ''}`.toLowerCase();
  const matched = SAFETY_OVERRIDE_KEYWORDS.find((kw) => combined.includes(kw));
  if (matched) {
    return {
      triggered: true,
      reason: `Safety override: report mentions "${matched}", requiring urgent human review.`,
    };
  }
  return { triggered: false };
}

export function calculateDynamicPriority(input: PriorityInput): PriorityBreakdown {
  const weights = input.weights ?? DEFAULT_PRIORITY_WEIGHTS;
  const dataQualityNotes: string[] = [];

  const sevRaw = normalizeSeverity(input.severity);
  const volRaw = normalizeReportVolume(input.uniqueSupportCount);
  const pop = normalizePopulationImpact(
    input.estimatedPopulationAffected,
    input.populationDataAvailable !== false
  );
  if (pop.note) dataQualityNotes.push(pop.note);

  const ess = normalizeEssentialServiceProximity(
    input.nearestEssentialServiceMeters,
    input.nearestEssentialServiceType
  );
  if (ess.note) dataQualityNotes.push(ess.note);

  const weatherRaw = normalizeWeatherExposure(
    input.category,
    input.weatherScenario ?? 'normal',
    input.liveRainfallMmPerHr
  );
  const recRaw = normalizeRecurrence(input.nearbyRecurringCount ?? 0);

  const weightSum =
    weights.severity +
    weights.reportVolume +
    weights.populationImpact +
    weights.essentialServiceProximity +
    weights.weatherExposure +
    weights.recurrence;
  const norm = weightSum > 0 ? 1 / weightSum : 1;

  const wSev = weights.severity * norm;
  const wVol = weights.reportVolume * norm;
  const wPop = weights.populationImpact * norm;
  const wEss = weights.essentialServiceProximity * norm;
  const wWea = weights.weatherExposure * norm;
  const wRec = weights.recurrence * norm;

  const weightedSev = round1(sevRaw * wSev);
  const weightedVol = round1(volRaw * wVol);
  const weightedPop = round1(pop.value * wPop);
  const weightedEss = round1(ess.value * wEss);
  const weightedWea = round1(weatherRaw * wWea);
  const weightedRec = round1(recRaw * wRec);

  let computedScore = Math.round(
    clamp(weightedSev + weightedVol + weightedPop + weightedEss + weightedWea + weightedRec)
  );

  const safetyEnabled = input.safetyOverrideEnabled !== false;
  const safety = safetyEnabled
    ? detectSafetyOverride({
        category: input.category,
        title: input.title,
        description: input.description,
        electricalHazardFlag: input.electricalHazardFlag,
      })
    : { triggered: false };

  const floor = input.safetyOverrideFloor ?? 84;
  let safetyOverrideApplied = false;
  if (safety.triggered && computedScore < floor) {
    computedScore = floor;
    safetyOverrideApplied = true;
  }

  let isManualOverride = false;
  let manualOverrideReason: string | undefined;
  if (input.manualOverride) {
    computedScore = Math.round(clamp(input.manualOverride.score));
    isManualOverride = true;
    manualOverrideReason = input.manualOverride.reason;
  }

  const level = getPriorityLevel(computedScore);

  const parts: string[] = [];
  if (input.nearestEssentialServiceMeters != null && input.nearestEssentialServiceMeters <= 500) {
    parts.push(
      `Located ~${Math.round(input.nearestEssentialServiceMeters)}m from ${
        input.nearestEssentialServiceName ?? input.nearestEssentialServiceType?.replace(/_/g, ' ') ?? 'an essential service'
      }.`
    );
  }
  if (input.uniqueSupportCount > 1) {
    parts.push(`${input.uniqueSupportCount} unique citizens have reported or supported this issue.`);
  } else {
    parts.push(`Single citizen report received; impact evaluated on hazard and context, not count alone.`);
  }
  if ((input.weatherScenario ?? 'normal') !== 'normal' && weatherRaw >= 45) {
    parts.push(
      `${WEATHER_SCENARIO_CONFIG[input.weatherScenario ?? 'normal'].label} scenario elevates damage and disruption risk.`
    );
  }
  if ((input.nearbyRecurringCount ?? 0) >= 2) {
    parts.push(`${input.nearbyRecurringCount} related historical incidents recorded nearby within 90 days.`);
  }
  if (safetyOverrideApplied && safety.reason) {
    parts.unshift(safety.reason);
  }
  if (isManualOverride && manualOverrideReason) {
    parts.unshift(`Manual officer override: ${manualOverrideReason}`);
  }

  return {
    score: computedScore,
    level,
    safetyOverrideApplied,
    safetyOverrideReason: safety.reason,
    factors: {
      severity: {
        raw: sevRaw,
        weight: round1(wSev * 100) / 100,
        weighted: weightedSev,
        explanation: `Assessed hazard severity ${input.severity}/5.`,
      },
      reportVolume: {
        raw: volRaw,
        weight: round1(wVol * 100) / 100,
        weighted: weightedVol,
        explanation: `${input.uniqueSupportCount} unique citizen(s) with diminishing returns curve.`,
      },
      populationImpact: {
        raw: pop.value,
        weight: round1(wPop * 100) / 100,
        weighted: weightedPop,
        explanation:
          input.estimatedPopulationAffected != null
            ? `~${Math.round(input.estimatedPopulationAffected).toLocaleString()} est. affected residents/commuters.`
            : 'Baseline used (no verified local footfall figure).',
      },
      essentialServiceProximity: {
        raw: ess.value,
        weight: round1(wEss * 100) / 100,
        weighted: weightedEss,
        explanation:
          input.nearestEssentialServiceMeters != null
            ? `${Math.round(input.nearestEssentialServiceMeters)}m from ${
                input.nearestEssentialServiceName ?? input.nearestEssentialServiceType?.replace(/_/g, ' ') ?? 'essential service'
              }.`
            : 'No nearby essential service mapped within threshold.',
      },
      weatherExposure: {
        raw: weatherRaw,
        weight: round1(wWea * 100) / 100,
        weighted: weightedWea,
        explanation: `${WEATHER_SCENARIO_CONFIG[input.weatherScenario ?? 'normal'].label} exposure scaled by category vulnerability.`,
      },
      recurrence: {
        raw: recRaw,
        weight: round1(wRec * 100) / 100,
        weighted: weightedRec,
        explanation: `${input.nearbyRecurringCount ?? 0} recurring nearby incidents in the past 90 days.`,
      },
    },
    plainLanguageSummary: parts.join(' '),
    calculatedAt: new Date().toISOString(),
    isManualOverride,
    manualOverrideReason,
    dataQualityNotes,
  };
}
