import {
  ACTIVE_ISSUE_STATUSES,
  CATEGORY_LABELS,
  type CopilotMessageResponse,
  type WeatherScenario,
} from '@civicsense/shared';
import { Department, Issue, Ward } from '../../models/index.js';
import { synthesizeCopilotAnswer } from '../ai/aiService.js';
import { computeWardHealthScores } from '../prediction/predictionService.js';
import { simulateMonsoonScenario } from '../weather/weatherService.js';

/**
 * Controlled backend query toolset for CivicSense AI Copilot.
 * Never executes LLM-generated DB queries. Respects caller authorization.
 */
export async function answerCopilotQuestion(
  question: string,
  options: { contextIssueId?: string; scenario?: WeatherScenario } = {}
): Promise<CopilotMessageResponse> {
  const q = question.toLowerCase();
  const now = new Date().toISOString();

  // Tool 1: Specific complaint explanation ("why did this complaint become critical")
  const idMatch = question.match(/CS-PNQ-\d{4}-\d{6}/i);
  if (idMatch || (q.includes('why') && options.contextIssueId)) {
    const issue = idMatch
      ? await Issue.findOne({ complaintId: idMatch[0].toUpperCase() }).lean()
      : await Issue.findById(options.contextIssueId).lean();

    if (issue) {
      const f = issue.priorityBreakdown?.factors;
      const fallback = `**${issue.complaintId}** ("${issue.title}") currently holds a priority score of **${issue.priorityScore}/100 (${issue.priorityLevel.toUpperCase()})**.\n\n${
        issue.priorityBreakdown?.plainLanguageSummary ?? ''
      }\n\nFactor contributions:\n- Severity: ${f?.severity.weighted}/${Math.round((f?.severity.weight ?? 0.3) * 100)}\n- Unique citizen reports: ${f?.reportVolume.weighted}/${Math.round((f?.reportVolume.weight ?? 0.2) * 100)}\n- Population impact: ${f?.populationImpact.weighted}/${Math.round((f?.populationImpact.weight ?? 0.15) * 100)}\n- Essential services: ${f?.essentialServiceProximity.weighted}/${Math.round((f?.essentialServiceProximity.weight ?? 0.15) * 100)}\n- Weather exposure: ${f?.weatherExposure.weighted}/${Math.round((f?.weatherExposure.weight ?? 0.1) * 100)}\n- Recurrence: ${f?.recurrence.weighted}/${Math.round((f?.recurrence.weight ?? 0.1) * 100)}`;

      const ai = await synthesizeCopilotAnswer(question, JSON.stringify({
        complaintId: issue.complaintId,
        title: issue.title,
        priorityScore: issue.priorityScore,
        priorityLevel: issue.priorityLevel,
        breakdown: issue.priorityBreakdown,
      }));

      return {
        answer: ai.text || fallback,
        source: ai.provider === 'gemini' ? 'ai_assisted' : 'deterministic_analytics',
        sourceNote:
          ai.provider === 'gemini'
            ? 'Synthesized by Gemini from verified complaint priority breakdown.'
            : 'Generated deterministically from stored priority breakdown (no Gemini key required).',
        generatedAt: now,
        references: [
          {
            complaintId: issue.complaintId,
            issueId: String(issue._id),
            title: issue.title,
            status: issue.status,
            priorityLevel: issue.priorityLevel,
            priorityScore: issue.priorityScore,
            wardName: issue.wardName,
            coordinates: issue.location.coordinates,
          },
        ],
        chart: f
          ? {
              type: 'bar',
              title: `Priority Contribution — ${issue.complaintId}`,
              xKey: 'factor',
              series: [{ key: 'points', label: 'Weighted points', color: '#0F766E' }],
              data: [
                { factor: 'Severity', points: f.severity.weighted },
                { factor: 'Reports', points: f.reportVolume.weighted },
                { factor: 'Population', points: f.populationImpact.weighted },
                { factor: 'Services', points: f.essentialServiceProximity.weighted },
                { factor: 'Weather', points: f.weatherExposure.weighted },
                { factor: 'Recurrence', points: f.recurrence.weighted },
              ],
            }
          : undefined,
        suggestedFollowUps: [
          'Which drainage issues may worsen during rainfall?',
          'Which ward has the most unresolved complaints?',
          "Generate today's municipal briefing.",
        ],
      };
    }
  }

  // Tool 2: Drainage / monsoon / rainfall risk
  if (q.includes('rain') || q.includes('monsoon') || q.includes('drain') || q.includes('flood') || q.includes('waterlog')) {
    const sim = await simulateMonsoonScenario(options.scenario ?? 'heavy');
    const topDrain = sim.allSimulated
      .filter((i) => ['drainage_blockage', 'waterlogging', 'open_manhole'].includes(i.category))
      .slice(0, 6);

    const fallback = `Under a **${sim.weather.label}** simulation (${sim.weather.rainfallMmPerHr} mm/hr), **${sim.comparison.newCriticalCount}** additional active complaints cross the Critical threshold (80+).\n\nTop drainage/waterlogging priorities:\n${topDrain
      .map((i) => `- **${i.complaintId}** (${i.wardName}): ${i.beforeScore} -> **${i.afterScore}/100**${i.corridorAffected ? ' [Emergency corridor]' : ''}`)
      .join('\n')}\n\nNote: This analysis runs inside an isolated simulation and does not alter live records.`;

    const ai = await synthesizeCopilotAnswer(
      question,
      JSON.stringify({ comparison: sim.comparison, topDrain })
    );

    return {
      answer: ai.text || fallback,
      source: ai.provider === 'gemini' ? 'ai_assisted' : 'deterministic_analytics',
      sourceNote:
        ai.provider === 'gemini'
          ? 'Synthesized by Gemini from isolated monsoon simulation results.'
          : 'Deterministic monsoon scoring simulation (no live records altered).',
      generatedAt: now,
      references: topDrain.map((i) => ({
        complaintId: i.complaintId,
        issueId: i.issueId,
        title: i.title,
        status: i.status,
        priorityLevel: i.afterLevel,
        priorityScore: i.afterScore,
        wardName: i.wardName,
        coordinates: i.coordinates,
      })),
      chart: {
        type: 'bar',
        title: 'Before vs Heavy Rainfall Priority Score',
        xKey: 'complaint',
        series: [
          { key: 'before', label: 'Normal', color: '#64748B' },
          { key: 'after', label: sim.weather.label, color: '#DC2626' },
        ],
        data: topDrain.slice(0, 5).map((i) => ({
          complaint: i.complaintId.slice(-6),
          before: i.beforeScore,
          after: i.afterScore,
        })),
      },
      suggestedFollowUps: [
        'Which ward has the most unresolved complaints?',
        'Show critical potholes near hospitals.',
        'Which department has the most overdue tasks?',
      ],
      pendingAction: topDrain[0]
        ? {
            actionType: 'create_preventive_task',
            description: `Create preventive pre-monsoon drainage inspection for ${topDrain[0].wardName} (${topDrain[0].complaintId})`,
            payload: {
              title: `Pre-monsoon drainage inspection — ${topDrain[0].wardName}`,
              description: `Recommended from Copilot analysis of ${topDrain[0].complaintId} under ${sim.weather.label}.`,
              category: topDrain[0].category,
              riskScore: topDrain[0].afterScore,
              relatedIssueIds: [topDrain[0].issueId],
              lng: topDrain[0].coordinates[0],
              lat: topDrain[0].coordinates[1],
              address: topDrain[0].address,
              sourceType: 'copilot',
            },
            requiresConfirmation: true,
          }
        : undefined,
    };
  }

  // Tool 3: Potholes / issues near hospitals
  if (q.includes('hospital') || q.includes('pothole')) {
    const nearHosp = await Issue.find({
      status: { $in: ACTIVE_ISSUE_STATUSES },
      'nearestEssentialService.type': 'hospital',
      'nearestEssentialService.distanceMeters': { $lte: 1200 },
    })
      .sort({ priorityScore: -1 })
      .limit(8)
      .lean();

    const filtered = q.includes('pothole')
      ? nearHosp.filter((i) => ['pothole', 'road_damage'].includes(i.category))
      : nearHosp;
    const list = filtered.length > 0 ? filtered : nearHosp;

    const fallback =
      list.length > 0
        ? `Found **${list.length}** active issue(s) within 1.2 km of mapped hospitals:\n${list
            .slice(0, 6)
            .map(
              (i) =>
                `- **${i.complaintId}** — ${CATEGORY_LABELS[i.category]} near ${i.nearestEssentialService?.name} (~${i.nearestEssentialService?.distanceMeters}m), Priority **${i.priorityScore}/100**`
            )
            .join('\n')}`
        : 'No active potholes or issues were found within 1.2 km of mapped hospitals.';

    const ai = await synthesizeCopilotAnswer(question, JSON.stringify(list.slice(0, 6)));

    return {
      answer: ai.text || fallback,
      source: ai.provider === 'gemini' ? 'ai_assisted' : 'deterministic_analytics',
      sourceNote:
        ai.provider === 'gemini'
          ? 'Gemini synthesis over geospatial MongoDB issue query.'
          : 'Deterministic MongoDB query over active hospital-adjacent issues.',
      generatedAt: now,
      references: list.slice(0, 6).map((i) => ({
        complaintId: i.complaintId,
        issueId: String(i._id),
        title: i.title,
        status: i.status,
        priorityLevel: i.priorityLevel,
        priorityScore: i.priorityScore,
        wardName: i.wardName,
        coordinates: i.location.coordinates,
      })),
      suggestedFollowUps: [
        'Which department has the most overdue tasks?',
        'Which locations have repeated road damage?',
        "Generate today's municipal briefing.",
      ],
    };
  }

  // Tool 4: Department overdue tasks
  if (q.includes('department') || q.includes('overdue') || q.includes('sla')) {
    const depts = await Department.find({}).lean();
    const rows = await Promise.all(
      depts.map(async (d) => {
        const [active, overdue, critical] = await Promise.all([
          Issue.countDocuments({ departmentId: d._id, status: { $in: ACTIVE_ISSUE_STATUSES } }),
          Issue.countDocuments({
            departmentId: d._id,
            status: { $in: ACTIVE_ISSUE_STATUSES },
            slaBreached: true,
          }),
          Issue.countDocuments({
            departmentId: d._id,
            status: { $in: ACTIVE_ISSUE_STATUSES },
            priorityLevel: 'critical',
          }),
        ]);
        return { department: d.shortName, fullName: d.name, active, overdue, critical };
      })
    );
    rows.sort((a, b) => b.overdue - a.overdue);

    const overdueIssues = await Issue.find({
      status: { $in: ACTIVE_ISSUE_STATUSES },
      slaBreached: true,
    })
      .sort({ priorityScore: -1 })
      .limit(5)
      .lean();

    const top = rows[0];
    const fallback = top
      ? `**${top.fullName}** currently has the highest overdue backlog with **${top.overdue}** SLA-breached active issue(s) (${top.active} total active, ${top.critical} critical). Prototype SLA targets apply.\n\nBreakdown:\n${rows
          .map((r) => `- ${r.fullName}: ${r.overdue} overdue / ${r.active} active`)
          .join('\n')}`
      : 'No department overdue records found.';

    return {
      answer: fallback,
      source: 'deterministic_analytics',
      sourceNote: 'Direct MongoDB aggregation across departments and prototype SLA flags.',
      generatedAt: now,
      references: overdueIssues.map((i) => ({
        complaintId: i.complaintId,
        issueId: String(i._id),
        title: i.title,
        status: i.status,
        priorityLevel: i.priorityLevel,
        priorityScore: i.priorityScore,
        wardName: i.wardName,
        coordinates: i.location.coordinates,
      })),
      chart: {
        type: 'bar',
        title: 'Active vs Overdue Issues by Department',
        xKey: 'department',
        series: [
          { key: 'active', label: 'Active', color: '#0F766E' },
          { key: 'overdue', label: 'Overdue (SLA)', color: '#DC2626' },
        ],
        data: rows,
      },
      suggestedFollowUps: [
        'Which ward has the most unresolved complaints?',
        'Compare ward performance over the last seven days.',
        "Generate today's municipal briefing.",
      ],
    };
  }

  // Tool 5: Repeated road damage / recurring locations
  if (q.includes('repeat') || q.includes('recurring')) {
    const recurring = await Issue.find({
      'recurrenceInformation.isRecurring': true,
      ...(q.includes('road') || q.includes('pothole')
        ? { category: { $in: ['pothole', 'road_damage'] } }
        : {}),
    })
      .sort({ 'recurrenceInformation.nearbyCount90d': -1, priorityScore: -1 })
      .limit(6)
      .lean();

    const fallback =
      recurring.length > 0
        ? `Identified **${recurring.length}** top recurring failure locations (90-day window):\n${recurring
            .map(
              (i) =>
                `- **${i.complaintId}** (${i.wardName}): ${CATEGORY_LABELS[i.category]} — ${i.recurrenceInformation.nearbyCount90d} nearby related incidents, Priority ${i.priorityScore}/100`
            )
            .join('\n')}`
        : 'No recurring incidents matched the query window.';

    return {
      answer: fallback,
      source: 'deterministic_analytics',
      sourceNote: 'Direct geospatial recurrence query across 90-day complaint history.',
      generatedAt: now,
      references: recurring.map((i) => ({
        complaintId: i.complaintId,
        issueId: String(i._id),
        title: i.title,
        status: i.status,
        priorityLevel: i.priorityLevel,
        priorityScore: i.priorityScore,
        wardName: i.wardName,
        coordinates: i.location.coordinates,
      })),
      suggestedFollowUps: [
        'Which drainage issues may worsen during rainfall?',
        'Show critical potholes near hospitals.',
      ],
    };
  }

  // Tool 6: Ward comparison / unresolved / briefing (default executive overview)
  const [wardHealth, totalActive, criticalActive, awaitingVerif, resolvedCount] = await Promise.all([
    computeWardHealthScores(),
    Issue.countDocuments({ status: { $in: ACTIVE_ISSUE_STATUSES } }),
    Issue.countDocuments({ status: { $in: ACTIVE_ISSUE_STATUSES }, priorityLevel: 'critical' }),
    Issue.countDocuments({ status: 'awaiting_verification' }),
    Issue.countDocuments({ status: { $in: ['resolved', 'closed'] } }),
  ]);

  const byUnresolved = [...wardHealth.wards].sort((a, b) => b.activeIssues - a.activeIssues);
  const worst = byUnresolved[0];
  const topRefs = await Issue.find({ status: { $in: ACTIVE_ISSUE_STATUSES } })
    .sort({ priorityScore: -1 })
    .limit(5)
    .lean();

  const isBriefing = q.includes('briefing') || q.includes('today') || q.includes('summary');
  const header = isBriefing
    ? `### Pune CivicSense Municipal Briefing\n- **Active complaints:** ${totalActive} (**${criticalActive}** critical)\n- **Awaiting officer verification:** ${awaitingVerif}\n- **Verified resolved/closed:** ${resolvedCount}\n- **City average ward health:** ${wardHealth.cityAverage}/100\n\n`
    : '';

  const fallback = `${header}${
    worst
      ? `**${worst.name}** currently carries the largest unresolved queue (**${worst.activeIssues}** active, **${worst.criticalActive}** critical, Health Score **${worst.healthScore}/100**). Weakest category: ${worst.weakestCategory.replace(/_/g, ' ')}.`
      : 'No ward records found.'
  }\n\nTop 3 wards by unresolved load:\n${byUnresolved
    .slice(0, 3)
    .map((w) => `- ${w.name}: ${w.activeIssues} active (${w.overdueCount} overdue), Health ${w.healthScore}/100`)
    .join('\n')}`;

  const ai = await synthesizeCopilotAnswer(
    question,
    JSON.stringify({
      totalActive,
      criticalActive,
      awaitingVerif,
      resolvedCount,
      cityAverage: wardHealth.cityAverage,
      topUnresolvedWards: byUnresolved.slice(0, 5),
    })
  );

  void Ward;

  return {
    answer: ai.text ? `${header}${ai.text}` : fallback,
    source: ai.provider === 'gemini' ? 'ai_assisted' : 'deterministic_analytics',
    sourceNote:
      ai.provider === 'gemini'
        ? 'Synthesized by Gemini from live MongoDB ward health & issue aggregations.'
        : 'Generated deterministically from live MongoDB aggregations (no fabricated metrics).',
    generatedAt: now,
    references: topRefs.map((i) => ({
      complaintId: i.complaintId,
      issueId: String(i._id),
      title: i.title,
      status: i.status,
      priorityLevel: i.priorityLevel,
      priorityScore: i.priorityScore,
      wardName: i.wardName,
      coordinates: i.location.coordinates,
    })),
    chart: {
      type: 'bar',
      title: 'Unresolved Complaints & Health Score by Ward',
      xKey: 'ward',
      series: [
        { key: 'active', label: 'Active', color: '#EA580C' },
        { key: 'health', label: 'Health Score', color: '#0F766E' },
      ],
      data: byUnresolved.slice(0, 6).map((w) => ({
        ward: w.name.split(' ')[0],
        active: w.activeIssues,
        health: w.healthScore,
      })),
    },
    suggestedFollowUps: [
      'Which drainage issues may worsen during rainfall?',
      'Which department has the most overdue tasks?',
      'Show critical potholes near hospitals.',
    ],
  };
}
