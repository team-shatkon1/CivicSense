import {
  ACTIVE_ISSUE_STATUSES,
  DEFAULT_HEALTH_WEIGHTS,
  WEATHER_SCENARIO_CONFIG,
  getPriorityLevel,
  type IssueCategory,
  type WeatherScenario,
} from '@civicsense/shared';
import {
  Feedback,
  Issue,
  PreventiveTask,
  RiskAssessment,
  SystemSettings,
  Ward,
} from '../../models/index.js';
import { haversineMeters } from '../geospatial/geoService.js';

export interface PredictiveRiskEngine {
  calculateWardRisks(scenario: WeatherScenario): Promise<unknown[]>;
}

/**
 * Explainable Rule-Based Risk Engine (v1).
 * Designed behind an interface so a validated ML model can replace it later
 * without changing API routes or UI consumers.
 */
export const ruleBasedRiskEngine: PredictiveRiskEngine = {
  async calculateWardRisks(scenario: WeatherScenario) {
    const wards = await Ward.find({}).lean();
    const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
    const weatherBase = WEATHER_SCENARIO_CONFIG[scenario]?.baseExposure ?? 12;

    const results = [];

    for (const ward of wards) {
      const wardIssues = await Issue.find({
        wardId: ward._id,
        createdAt: { $gte: ninetyDaysAgo },
        status: { $ne: 'duplicate' },
      })
        .select(
          'complaintId title category status priorityScore createdAt resolvedAt location recurrenceInformation address'
        )
        .lean();

      const groups: Array<{
        infraType: 'drainage' | 'road_surface' | 'lighting';
        categories: IssueCategory[];
        inspection: string;
        action: string;
        weatherSens: number;
      }> = [
        {
          infraType: 'drainage',
          categories: ['drainage_blockage', 'waterlogging', 'open_manhole'],
          inspection: 'Stormwater drain chamber & grating inspection',
          action: 'Schedule pre-monsoon desilting and grating clearance before next heavy rainfall.',
          weatherSens: 1.0,
        },
        {
          infraType: 'road_surface',
          categories: ['pothole', 'road_damage', 'water_leakage'],
          inspection: 'Road base integrity & moisture seepage check',
          action: 'Inspect sub-base for leakage weakening and schedule preventive cold-mix patching.',
          weatherSens: 0.78,
        },
        {
          infraType: 'lighting',
          categories: ['broken_streetlight'],
          inspection: 'Feeder box & earthing safety audit',
          action: 'Inspect luminaire insulation and circuit breakers along pedestrian stretches.',
          weatherSens: 0.45,
        },
      ];

      for (const grp of groups) {
        const subset = wardIssues.filter((i) => grp.categories.includes(i.category as IssueCategory));
        if (subset.length < 2 && grp.infraType !== 'drainage') continue;

        const unresolved = subset.filter((i) => ACTIVE_ISSUE_STATUSES.includes(i.status));
        const recurring = subset.filter((i) => i.recurrenceInformation?.isRecurring);
        const recentRepairs = subset.filter((i) => i.resolvedAt != null).length;

        const densityScore = Math.min(25, subset.length * 3.5);
        const recurrenceScore = Math.min(25, recurring.length * 6 + (subset.length >= 4 ? 5 : 0));
        const rainfallScore = Math.round(
          ((weatherBase * grp.weatherSens + ward.drainageVulnerability * (grp.infraType === 'drainage' ? 0.35 : 0.12)) /
            135) *
            25
        );
        const unresolvedScore = Math.min(15, unresolved.length * 3.5);
        const repairChurnScore = Math.min(10, recentRepairs * 2);

        const riskIndex = Math.min(
          100,
          Math.max(10, Math.round(densityScore + recurrenceScore + rainfallScore + unresolvedScore + repairChurnScore))
        );
        const riskLevel = getPriorityLevel(riskIndex);

        const centerIssue = unresolved[0] ?? subset[0];
        const coords: [number, number] = centerIssue?.location?.coordinates ?? ward.center.coordinates;

        results.push({
          locality: centerIssue?.address ? centerIssue.address.split(',')[0] : `${ward.name}, Pune`,
          wardId: ward._id,
          wardName: ward.name,
          infrastructureType: grp.infraType,
          location: { type: 'Point', coordinates: coords },
          riskIndex,
          riskLevel,
          factors: [
            {
              name: 'Historical complaint density (90d)',
              score: Math.round(densityScore),
              maxScore: 25,
              detail: `${subset.length} related complaints recorded in ${ward.name}.`,
            },
            {
              name: 'Repeated failure pattern',
              score: Math.round(recurrenceScore),
              maxScore: 25,
              detail: `${recurring.length} complaints flagged as recurring near prior incidents.`,
            },
            {
              name: `Rainfall exposure (${WEATHER_SCENARIO_CONFIG[scenario].label})`,
              score: Math.min(25, rainfallScore),
              maxScore: 25,
              detail: `Scenario rainfall ${WEATHER_SCENARIO_CONFIG[scenario].rainfallMmPerHr} mm/hr; ward drainage vulnerability ${ward.drainageVulnerability}/100.`,
            },
            {
              name: 'Unresolved backlog duration',
              score: Math.round(unresolvedScore),
              maxScore: 15,
              detail: `${unresolved.length} currently unresolved incidents in this cluster.`,
            },
            {
              name: 'Repeated repair frequency',
              score: Math.round(repairChurnScore),
              maxScore: 10,
              detail: `${recentRepairs} prior resolved complaints indicate repeat patch wear.`,
            },
          ],
          supportingIssues: subset.slice(0, 6).map((s) => ({
            issueId: String(s._id),
            complaintId: s.complaintId,
            title: s.title,
            category: s.category,
            status: s.status,
            priorityScore: s.priorityScore,
          })),
          suggestedInspection: grp.inspection,
          recommendedAction: grp.action,
          dataSource: 'rule_based_engine_v1 (explainable heuristic — not a statistical probability)',
          scenario,
          lastCalculatedAt: new Date().toISOString(),
          isDemo: true,
        });
      }
    }

    return results.sort((a, b) => b.riskIndex - a.riskIndex);
  },
};

export async function getRiskAssessments(scenario?: WeatherScenario) {
  const settings = await SystemSettings.findOne({ key: 'global' }).lean();
  const activeScenario = scenario ?? settings?.activeWeatherScenario ?? 'normal';
  const liveComputed = await ruleBasedRiskEngine.calculateWardRisks(activeScenario);
  // Persist latest snapshot in background for normal scenario
  if (!scenario) {
    const existingCount = await RiskAssessment.countDocuments({ scenario: activeScenario });
    if (existingCount === 0 && liveComputed.length > 0) {
      await RiskAssessment.insertMany(
        liveComputed.slice(0, 18).map((r) => {
          const item = r as Record<string, unknown>;
          return {
            locality: item.locality,
            wardId: item.wardId,
            wardName: item.wardName,
            infrastructureType: item.infrastructureType,
            location: item.location,
            riskIndex: item.riskIndex,
            riskLevel: item.riskLevel,
            factors: item.factors,
            supportingIssueIds: ((item.supportingIssues as Array<{ issueId: string }>) ?? []).map(
              (s) => s.issueId
            ),
            suggestedInspection: item.suggestedInspection,
            recommendedAction: item.recommendedAction,
            dataSource: 'rule_based_engine_v1',
            scenario: activeScenario,
            lastCalculatedAt: new Date(),
            isDemo: true,
          };
        })
      ).catch(() => {});
    }
  }
  return {
    scenario: activeScenario,
    disclaimer:
      'Risk Index (0–100) is a deterministic rule-based indicator for prioritization — NOT a statistically validated probability of failure.',
    items: liveComputed,
  };
}

/**
 * Root-Cause Intelligence Engine:
 * Finds spatially & temporally linked complaint chains using domain rules.
 * Always phrases findings cautiously ("Possible contributing factor", never proven causation).
 */
export async function analyzeRootCauseChains() {
  const ninetyDaysAgo = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const issues = await Issue.find({
    createdAt: { $gte: ninetyDaysAgo },
    status: { $ne: 'duplicate' },
  })
    .select('complaintId title category status priorityScore wardName address location createdAt')
    .sort({ createdAt: 1 })
    .lean();

  const rules: Array<{
    id: string;
    label: string;
    upstream: IssueCategory;
    downstream: IssueCategory;
    consequence?: IssueCategory;
    radiusMeters: number;
    explanation: string;
    recommendation: string;
  }> = [
    {
      id: 'leak_to_pothole',
      label: 'Water leakage weakening asphalt',
      upstream: 'water_leakage',
      downstream: 'pothole',
      consequence: 'road_damage',
      radiusMeters: 450,
      explanation:
        'Possible contributing factor: sustained subsurface seepage from nearby pipeline leaks can weaken asphalt base layers and accelerate recurring potholes.',
      recommendation: 'Conduct combined Water Supply + Road Department inspection before resurfacing.',
    },
    {
      id: 'garbage_to_drain',
      label: 'Waste accumulation clogging stormwater drain',
      upstream: 'garbage_overflow',
      downstream: 'drainage_blockage',
      consequence: 'waterlogging',
      radiusMeters: 480,
      explanation:
        'Possible contributing factor: spilled waste near curbs may wash into drain gratings and contribute to recurring blockages and localized waterlogging.',
      recommendation: 'Schedule joint SWM waste clearance and Drainage grating inspection.',
    },
    {
      id: 'drain_to_waterlog',
      label: 'Drainage blockage driving waterlogging & surface wear',
      upstream: 'drainage_blockage',
      downstream: 'waterlogging',
      consequence: 'pothole',
      radiusMeters: 520,
      explanation:
        'Possible contributing factor: blocked drainage outlets retain stormwater over the carriageway, raising waterlogging risk and degrading tarmac.',
      recommendation: 'Clear downstream drainage trunk first, then repair surface potholes.',
    },
  ];

  const chains: Array<{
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
      status: string;
      priorityScore: number;
      stage: 'possible_upstream' | 'linked_incident' | 'downstream_impact';
      distanceFromUpstreamMeters: number;
    }>;
    edges: Array<{ from: string; to: string; label: string }>;
  }> = [];

  for (const rule of rules) {
    const upstreams = issues.filter((i) => i.category === rule.upstream);
    for (const up of upstreams) {
      const nearbyDown = issues.filter(
        (d) =>
          String(d._id) !== String(up._id) &&
          d.category === rule.downstream &&
          haversineMeters(
            up.location.coordinates[0],
            up.location.coordinates[1],
            d.location.coordinates[0],
            d.location.coordinates[1]
          ) <= rule.radiusMeters
      );
      if (nearbyDown.length === 0) continue;
      const down = nearbyDown[0];
      const nearbyCons = rule.consequence
        ? issues.find(
            (c) =>
              String(c._id) !== String(up._id) &&
              String(c._id) !== String(down._id) &&
              c.category === rule.consequence &&
              haversineMeters(
                down.location.coordinates[0],
                down.location.coordinates[1],
                c.location.coordinates[0],
                c.location.coordinates[1]
              ) <= rule.radiusMeters
          )
        : undefined;

      const nodes: (typeof chains)[number]['nodes'] = [
        {
          issueId: String(up._id),
          complaintId: up.complaintId,
          title: up.title,
          category: up.category,
          status: up.status,
          priorityScore: up.priorityScore,
          stage: 'possible_upstream',
          distanceFromUpstreamMeters: 0,
        },
        {
          issueId: String(down._id),
          complaintId: down.complaintId,
          title: down.title,
          category: down.category,
          status: down.status,
          priorityScore: down.priorityScore,
          stage: 'linked_incident',
          distanceFromUpstreamMeters: haversineMeters(
            up.location.coordinates[0],
            up.location.coordinates[1],
            down.location.coordinates[0],
            down.location.coordinates[1]
          ),
        },
      ];
      const edges: (typeof chains)[number]['edges'] = [
        {
          from: up.complaintId,
          to: down.complaintId,
          label: 'Possible contributing factor',
        },
      ];

      if (nearbyCons) {
        nodes.push({
          issueId: String(nearbyCons._id),
          complaintId: nearbyCons.complaintId,
          title: nearbyCons.title,
          category: nearbyCons.category,
          status: nearbyCons.status,
          priorityScore: nearbyCons.priorityScore,
          stage: 'downstream_impact',
          distanceFromUpstreamMeters: haversineMeters(
            up.location.coordinates[0],
            up.location.coordinates[1],
            nearbyCons.location.coordinates[0],
            nearbyCons.location.coordinates[1]
          ),
        });
        edges.push({
          from: down.complaintId,
          to: nearbyCons.complaintId,
          label: 'Related downstream impact',
        });
      }

      // Deduplicate similar ward+rule chains
      const dupKey = `${rule.id}:${up.wardName ?? 'pune'}`;
      if (!chains.some((c) => c.chainId.startsWith(dupKey))) {
        chains.push({
          chainId: `${dupKey}:${up.complaintId}`,
          ruleLabel: rule.label,
          wardName: up.wardName ?? 'Pune',
          locality: up.address.split(',')[0],
          confidenceLabel: 'Spatial & temporal correlation (inspection required)',
          explanation: rule.explanation,
          recommendation: rule.recommendation,
          nodes,
          edges,
        });
      }
      if (chains.length >= 8) break;
    }
  }

  return {
    disclaimer:
      'Relationships reflect configurable spatial/temporal patterns only — never proven causation without on-site engineering inspection.',
    chains,
  };
}

/**
 * Explainable Ward Health Score (0..100, higher is better).
 */
export async function computeWardHealthScores() {
  const settings = await SystemSettings.findOne({ key: 'global' }).lean();
  const weights = settings?.healthScoreWeights ?? DEFAULT_HEALTH_WEIGHTS;
  const wards = await Ward.find({}).lean();
  const [issues, feedbacks, preventiveTasks] = await Promise.all([
    Issue.find({ status: { $ne: 'duplicate' } }).lean(),
    Feedback.find({}).lean(),
    PreventiveTask.find({}).lean(),
  ]);

  const fbByIssue = new Map<string, number[]>();
  for (const fb of feedbacks) {
    const key = String(fb.issueId);
    const arr = fbByIssue.get(key) ?? [];
    arr.push(fb.rating);
    fbByIssue.set(key, arr);
  }

  const wardScores = wards.map((ward) => {
    const wi = issues.filter((i) => String(i.wardId) === String(ward._id));
    const total = wi.length;
    const sufficientData = total >= 5;

    const resolved = wi.filter((i) => ['resolved', 'closed'].includes(i.status));
    const resolutionRate = total > 0 ? (resolved.length / total) * 100 : 75;

    const slaEligible = wi.filter((i) => i.slaDeadline != null);
    const slaOnTime = slaEligible.filter((i) => !i.slaBreached);
    const slaCompliance =
      slaEligible.length > 0 ? (slaOnTime.length / slaEligible.length) * 100 : 80;

    const recurringCount = wi.filter((i) => i.recurrenceInformation?.isRecurring).length;
    const recurrencePerformance = total > 0 ? Math.max(0, 100 - (recurringCount / total) * 140) : 85;

    const activeCritical = wi.filter(
      (i) => ACTIVE_ISSUE_STATUSES.includes(i.status) && i.priorityLevel === 'critical'
    ).length;
    const popFactor = ward.populationEstimate ? ward.populationEstimate / 100000 : 1;
    const adjustedCritical = activeCritical / Math.max(0.6, popFactor);
    const criticalBurdenScore = Math.max(0, 100 - adjustedCritical * 18);

    const ratings: number[] = [];
    for (const issue of wi) {
      const rs = fbByIssue.get(String(issue._id));
      if (rs) ratings.push(...rs);
    }
    const citizenSatisfaction =
      ratings.length > 0
        ? (ratings.reduce((a, b) => a + b, 0) / ratings.length / 5) * 100
        : null;

    const wTasks = preventiveTasks.filter((t) => String(t.wardId) === String(ward._id));
    const preventiveCompletion =
      wTasks.length > 0
        ? (wTasks.filter((t) => t.status === 'completed').length / wTasks.length) * 100
        : 60;

    const score = Math.round(
      resolutionRate * weights.resolutionPerformance +
        slaCompliance * weights.slaCompliance +
        recurrencePerformance * weights.recurrencePerformance +
        criticalBurdenScore * weights.criticalIssueBurden +
        (citizenSatisfaction ?? 72) * weights.citizenSatisfaction +
        preventiveCompletion * weights.preventiveMaintenance
    );

    const catCounts = new Map<string, { total: number; resolved: number }>();
    for (const issue of wi) {
      const c = catCounts.get(issue.category) ?? { total: 0, resolved: 0 };
      c.total += 1;
      if (['resolved', 'closed'].includes(issue.status)) c.resolved += 1;
      catCounts.set(issue.category, c);
    }
    const catRates = Array.from(catCounts.entries())
      .map(([cat, v]) => ({ category: cat, rate: v.resolved / v.total, unresolved: v.total - v.resolved }))
      .sort((a, b) => b.rate - a.rate);

    const strongestCategory = catRates[0]?.category ?? 'general';
    const weakestCategory = catRates[catRates.length - 1]?.category ?? 'general';

    const majorUnresolved = wi
      .filter((i) => ACTIVE_ISSUE_STATUSES.includes(i.status))
      .sort((a, b) => b.priorityScore - a.priorityScore)
      .slice(0, 3)
      .map((i) => ({
        complaintId: i.complaintId,
        title: i.title,
        priorityScore: i.priorityScore,
        category: i.category,
      }));

    return {
      wardId: String(ward._id),
      code: ward.code,
      name: ward.name,
      zone: ward.zone,
      center: ward.center.coordinates,
      populationEstimate: ward.populationEstimate,
      populationSource: ward.populationSource,
      sufficientData,
      sampleSize: total,
      healthScore: Math.max(0, Math.min(100, score)),
      totalIssues: total,
      activeIssues: wi.filter((i) => ACTIVE_ISSUE_STATUSES.includes(i.status)).length,
      resolvedIssues: resolved.length,
      criticalActive: activeCritical,
      overdueCount: wi.filter((i) => i.slaBreached && ACTIVE_ISSUE_STATUSES.includes(i.status)).length,
      drainageVulnerability: ward.drainageVulnerability,
      monsoonRiskLevel: ward.monsoonRiskLevel,
      breakdown: {
        resolutionPerformance: Math.round(resolutionRate),
        slaCompliance: Math.round(slaCompliance),
        recurrencePerformance: Math.round(recurrencePerformance),
        criticalIssueBurden: Math.round(criticalBurdenScore),
        citizenSatisfaction: citizenSatisfaction != null ? Math.round(citizenSatisfaction) : null,
        preventiveMaintenance: Math.round(preventiveCompletion),
      },
      strongestCategory,
      weakestCategory,
      majorUnresolved,
      recommendation:
        activeCritical > 0
          ? `Prioritize ${activeCritical} critical active issue(s) and address ${weakestCategory.replace(/_/g, ' ')} backlog.`
          : `Maintain preventive maintenance schedule targeting ${weakestCategory.replace(/_/g, ' ')}.`,
    };
  });

  const ranked = wardScores
    .sort((a, b) => b.healthScore - a.healthScore)
    .map((w, idx) => ({ ...w, rank: idx + 1 }));

  const cityAverage =
    ranked.length > 0
      ? Math.round(ranked.reduce((a, b) => a + b.healthScore, 0) / ranked.length)
      : 0;

  return {
    cityAverage,
    weights,
    wards: ranked,
  };
}
