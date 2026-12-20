import {
  calculateDynamicPriority,
  DEFAULT_PRIORITY_WEIGHTS,
  DEFAULT_SLA_TARGETS_HOURS,
  type IssueCategory,
  type PriorityBreakdown,
  type PriorityLevel,
  type WeatherScenario,
} from '@civicsense/shared';
import {
  Issue,
  PriorityHistory,
  SystemSettings,
  Ward,
  type IIssue,
} from '../../models/index.js';
import {
  countNearbyRecurringIssues,
  evaluateEmergencyCorridorProximity,
  findNearestEssentialService,
} from '../geospatial/geoService.js';

export function getSlaHoursForLevel(
  level: PriorityLevel,
  targets = DEFAULT_SLA_TARGETS_HOURS
): number {
  return targets[level] ?? 72;
}

export async function getSystemScoringConfig() {
  const settings = await SystemSettings.findOne({ key: 'global' }).lean();
  return {
    weights: settings?.priorityWeights ?? DEFAULT_PRIORITY_WEIGHTS,
    slaTargets: settings?.slaTargetsHours ?? DEFAULT_SLA_TARGETS_HOURS,
    safetyOverrideEnabled: settings?.safetyOverrideEnabled ?? true,
    safetyOverrideFloor: settings?.safetyOverrideFloor ?? 84,
    activeWeatherScenario: (settings?.activeWeatherScenario ?? 'normal') as WeatherScenario,
  };
}

export function estimatePopulationForIssue(
  wardPopulationEstimate: number | null | undefined,
  category: IssueCategory,
  nearCorridor: boolean
): number | null {
  if (!wardPopulationEstimate) return null;
  // Transparent heuristic: localized corridor impact fraction of ward population
  const categoryFactor: Record<IssueCategory, number> = {
    waterlogging: 0.045,
    drainage_blockage: 0.032,
    open_manhole: 0.025,
    pothole: 0.035,
    road_damage: 0.04,
    fallen_tree: 0.028,
    water_leakage: 0.022,
    garbage_overflow: 0.018,
    broken_streetlight: 0.016,
    damaged_footpath: 0.014,
    other: 0.01,
  };
  const multiplier = nearCorridor ? 1.8 : 1.0;
  return Math.round(wardPopulationEstimate * (categoryFactor[category] ?? 0.015) * multiplier);
}

export async function computePriorityForLocation(params: {
  lng: number;
  lat: number;
  category: IssueCategory;
  severity: number;
  uniqueSupportCount: number;
  title?: string;
  description?: string;
  electricalHazardFlag?: boolean;
  wardId?: string;
  excludeIssueId?: string;
  weatherScenarioOverride?: WeatherScenario;
  liveRainfallMmPerHr?: number | null;
  manualOverride?: { score: number; reason: string };
}) {
  const config = await getSystemScoringConfig();
  const [nearestService, corridorImpact, recurrence, ward] = await Promise.all([
    findNearestEssentialService(params.lng, params.lat),
    evaluateEmergencyCorridorProximity(params.lng, params.lat),
    countNearbyRecurringIssues(params.lng, params.lat, params.category, params.excludeIssueId),
    params.wardId ? Ward.findById(params.wardId).lean() : Promise.resolve(null),
  ]);

  const effectiveServiceDist =
    corridorImpact?.isAffected &&
    (!nearestService || corridorImpact.distanceMeters < nearestService.distanceMeters)
      ? corridorImpact.distanceMeters
      : nearestService?.distanceMeters ?? null;
  const effectiveServiceType =
    corridorImpact?.isAffected &&
    (!nearestService || corridorImpact.distanceMeters < nearestService.distanceMeters)
      ? 'emergency_corridor'
      : nearestService?.type;
  const effectiveServiceName =
    corridorImpact?.isAffected &&
    (!nearestService || corridorImpact.distanceMeters < nearestService.distanceMeters)
      ? corridorImpact.corridorName
      : nearestService?.name;

  const estPop = estimatePopulationForIssue(
    ward?.populationEstimate,
    params.category,
    Boolean(corridorImpact?.isAffected)
  );

  const breakdown = calculateDynamicPriority({
    severity: params.severity,
    uniqueSupportCount: params.uniqueSupportCount,
    category: params.category,
    title: params.title,
    description: params.description,
    electricalHazardFlag: params.electricalHazardFlag,
    estimatedPopulationAffected: estPop,
    populationDataAvailable: estPop != null,
    nearestEssentialServiceMeters: effectiveServiceDist,
    nearestEssentialServiceType: effectiveServiceType,
    nearestEssentialServiceName: effectiveServiceName,
    weatherScenario: params.weatherScenarioOverride ?? config.activeWeatherScenario,
    liveRainfallMmPerHr: params.liveRainfallMmPerHr,
    nearbyRecurringCount: recurrence.count,
    manualOverride: params.manualOverride,
    weights: config.weights,
    safetyOverrideEnabled: config.safetyOverrideEnabled,
    safetyOverrideFloor: config.safetyOverrideFloor,
  });

  const slaHours = getSlaHoursForLevel(breakdown.level, config.slaTargets);

  return {
    breakdown,
    nearestService,
    corridorImpact,
    recurrence,
    estimatedPopulationAffected: estPop,
    slaHours,
  };
}

export async function recalculateAndSaveIssuePriority(
  issue: IIssue,
  triggerType:
    | 'support_added'
    | 'severity_updated'
    | 'weather_change'
    | 'recurrence_update'
    | 'manual_override'
    | 'context_update',
  reason: string,
  actorId?: string,
  manualOverride?: { score: number; reason: string }
): Promise<{ issue: IIssue; breakdown: PriorityBreakdown; changed: boolean }> {
  const prevScore = issue.priorityScore;
  const prevLevel = issue.priorityLevel;

  const computed = await computePriorityForLocation({
    lng: issue.location.coordinates[0],
    lat: issue.location.coordinates[1],
    category: issue.category,
    severity: issue.severity,
    uniqueSupportCount: issue.uniqueSupportCount,
    title: issue.title,
    description: issue.description,
    electricalHazardFlag: issue.electricalHazardFlag,
    wardId: issue.wardId ? String(issue.wardId) : undefined,
    excludeIssueId: String(issue._id),
    manualOverride,
  });

  issue.priorityScore = computed.breakdown.score;
  issue.priorityLevel = computed.breakdown.level;
  issue.priorityBreakdown = computed.breakdown;
  issue.estimatedPopulationAffected = computed.estimatedPopulationAffected;
  issue.recurrenceInformation = {
    nearbyCount90d: computed.recurrence.count,
    isRecurring: computed.recurrence.count >= 2,
    lastSimilarDate: computed.recurrence.lastSimilarDate,
    relatedIssueIds: computed.recurrence.relatedIssueIds,
    clusterKey: `${issue.wardName ?? 'pune'}-${issue.category}`,
  };
  if (computed.nearestService) {
    issue.nearestEssentialService = {
      assetId: computed.nearestService.assetId as unknown as IIssue['nearestEssentialService'] extends infer T
        ? T extends { assetId?: infer A }
          ? A
          : never
        : never,
      name: computed.nearestService.name,
      type: computed.nearestService.type,
      distanceMeters: computed.nearestService.distanceMeters,
    };
  }
  if (computed.corridorImpact) {
    issue.emergencyCorridorImpact = {
      corridorName: computed.corridorImpact.corridorName,
      distanceMeters: computed.corridorImpact.distanceMeters,
      isAffected: computed.corridorImpact.isAffected,
    };
  }

  // Only tighten SLA deadline if priority escalated
  if (
    !issue.resolvedAt &&
    computed.slaHours &&
    (!issue.slaHours || computed.slaHours < issue.slaHours)
  ) {
    issue.slaHours = computed.slaHours;
    issue.slaDeadline = new Date(issue.createdAt.getTime() + computed.slaHours * 3600 * 1000);
  }
  issue.slaBreached = Boolean(
    !issue.resolvedAt && issue.slaDeadline && issue.slaDeadline.getTime() < Date.now()
  );

  await issue.save();

  const changed = prevScore !== issue.priorityScore || prevLevel !== issue.priorityLevel || Boolean(manualOverride);
  if (changed) {
    await PriorityHistory.create({
      issueId: issue._id,
      previousScore: prevScore,
      newScore: issue.priorityScore,
      previousLevel: prevLevel,
      newLevel: issue.priorityLevel,
      reason,
      triggerType,
      actorId,
      breakdownSnapshot: computed.breakdown,
    });
  }

  return { issue, breakdown: computed.breakdown, changed };
}
