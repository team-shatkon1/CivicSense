import { GoogleGenerativeAI } from '@google/generative-ai';
import {
  CATEGORY_LABELS,
  CATEGORY_TO_DEPARTMENT_CODE,
  DEPARTMENTS_SEED_META,
  ISSUE_CATEGORIES,
  type AiAnalysisResult,
  type IssueCategory,
  type RepairVerificationAiResult,
} from '@civicsense/shared';
import { env } from '../../config/env.js';

const DEPT_NAME_BY_CODE: Record<string, string> = Object.fromEntries(
  DEPARTMENTS_SEED_META.map((d) => [d.code, d.name])
);

function getGeminiModel() {
  if (!env.geminiApiKey) return null;
  try {
    const genAI = new GoogleGenerativeAI(env.geminiApiKey);
    return genAI.getGenerativeModel({ model: env.geminiModel });
  } catch {
    return null;
  }
}

function heuristicClassify(hintText = '', filename = ''): AiAnalysisResult {
  const combined = `${hintText} ${filename}`.toLowerCase();
  let category: IssueCategory = 'road_damage';
  let severity: 1 | 2 | 3 | 4 | 5 = 3;
  let visibleHazards: string[] = ['Surface obstruction requiring field verification'];
  let title = 'Civic infrastructure issue reported';
  let description =
    'Photo uploaded for municipal inspection. Please review the detected category, severity, and location before submitting.';

  if (/manhole|uncovered|chamber/.test(combined)) {
    category = 'open_manhole';
    severity = 5;
    visibleHazards = ['Open fall hazard', 'Risk to pedestrians and two-wheelers', 'Severe night visibility risk'];
    title = 'Uncovered manhole hazard on roadway';
    description = 'Uncovered circular utility opening detected on road surface. Marked for urgent human safety review.';
  } else if (/drain|nala|sewer|gutter|grate|silt|block/.test(combined)) {
    category = 'drainage_blockage';
    severity = 4;
    visibleHazards = ['Restricted stormwater flow', 'Stagnant pooling risk', 'Monsoon waterlogging escalation'];
    title = 'Blocked roadside stormwater drain';
    description = 'Debris and silt accumulation appear to obstruct roadside drainage inflow. May cause localized waterlogging during rain.';
  } else if (/waterlog|flood|puddle|submerg|monsoon/.test(combined)) {
    category = 'waterlogging';
    severity = 4;
    visibleHazards = ['Standing water on carriageway', 'Hidden surface hazards', 'Traffic slowdown'];
    title = 'Waterlogging across road stretch';
    description = 'Standing rainwater pooling across traffic lane, likely linked to insufficient drainage discharge.';
  } else if (/pothole|crater|pit|tarmac|asphalt/.test(combined)) {
    category = 'pothole';
    severity = 4;
    visibleHazards = ['Two-wheeler skidding risk', 'Axle/tire damage potential', 'Expanding edge cracks'];
    title = 'Deep asphalt pothole on main lane';
    description = 'Visible pavement cavity with broken asphalt edges along active roadway surface.';
  } else if (/garbage|trash|waste|litter|dump|bin/.test(combined)) {
    category = 'garbage_overflow';
    severity = 3;
    visibleHazards = ['Sanitation hazard', 'Footpath obstruction', 'Potential drain clogging if swept by rain'];
    title = 'Overflowing roadside waste bin';
    description = 'Municipal waste container appears full with spilled refuse accumulating on the adjacent pavement.';
  } else if (/light|lamp|pole|dark|wire|electric/.test(combined)) {
    category = 'broken_streetlight';
    severity = 3;
    visibleHazards = ['Reduced night visibility', 'Pedestrian safety concern'];
    title = 'Damaged or unlit streetlight fixture';
    description = 'Public lighting fixture appears damaged or inactive along pedestrian walkway. Check wiring for electrical hazard.';
  } else if (/leak|pipe|burst|water/.test(combined)) {
    category = 'water_leakage';
    severity = 3;
    visibleHazards = ['Continuous water loss', 'Road subgrade weakening'];
    title = 'Water supply pipeline leakage';
    description = 'Ongoing water seepage reported near street edge; prolonged saturation may weaken surrounding asphalt.';
  } else if (/tree|branch|fallen/.test(combined)) {
    category = 'fallen_tree';
    severity = 4;
    visibleHazards = ['Lane obstruction', 'Overhead cable risk'];
    title = 'Fallen tree or branch obstructing passage';
    description = 'Tree debris appears to obstruct carriageway or footpath access.';
  } else if (/footpath|sidewalk|paver|walkway/.test(combined)) {
    category = 'damaged_footpath';
    severity = 2;
    visibleHazards = ['Tripping hazard', 'Reduced pedestrian accessibility'];
    title = 'Damaged pedestrian footpath tiles';
    description = 'Broken or uneven walkway pavers reported along public sidewalk.';
  }

  const deptCode = CATEGORY_TO_DEPARTMENT_CODE[category];
  return {
    category,
    suggestedTitle: title,
    description,
    severity,
    visibleHazards,
    suggestedDepartment: DEPT_NAME_BY_CODE[deptCode] ?? 'Road Department',
    uncertainty:
      'Classified via rule-based fallback using image metadata/context (Gemini API key not configured). Always verify fields before submission.',
    requiresHumanReview: true,
    provider: 'rule_based_fallback',
    disclaimer:
      'Rule-based fallback suggestion — no exact physical measurements or calibrated confidence percentages are claimed.',
  };
}

export async function analyzeIssueImage(params: {
  imageBuffer?: Buffer;
  mimeType?: string;
  hintText?: string;
  filename?: string;
}): Promise<AiAnalysisResult> {
  const model = getGeminiModel();
  if (!model || !params.imageBuffer) {
    return heuristicClassify(params.hintText, params.filename);
  }

  try {
    const prompt = `You are a civic infrastructure triage assistant for Pune municipal operations.
Analyze the attached photograph strictly for visible civic issues.
Do NOT invent exact measurements (cm, meters, liters) or calibrated confidence percentages.
Return ONLY valid raw JSON matching this schema:
{
  "category": one of ${JSON.stringify(ISSUE_CATEGORIES)},
  "suggestedTitle": short factual title under 90 chars,
  "description": concise factual description of visible condition,
  "severity": integer 1 to 5 (5 = immediate life/safety danger like open manhole or live wire),
  "visibleHazards": array of 1-4 concise visible hazard phrases,
  "suggestedDepartment": municipal department name,
  "uncertainty": honest sentence about what cannot be determined from this photo alone,
  "requiresHumanReview": true
}
Optional citizen context note: "${(params.hintText ?? '').slice(0, 300)}"`;

    const result = await model.generateContent([
      prompt,
      {
        inlineData: {
          data: params.imageBuffer.toString('base64'),
          mimeType: params.mimeType ?? 'image/jpeg',
        },
      },
    ]);

    const rawText = result.response.text();
    const jsonMatch = rawText.match(/\{[\s\S]*\}/);
    if (!jsonMatch) throw new Error('Non-JSON AI output');
    const parsed = JSON.parse(jsonMatch[0]) as Partial<AiAnalysisResult>;

    const cat = ISSUE_CATEGORIES.includes(parsed.category as IssueCategory)
      ? (parsed.category as IssueCategory)
      : 'other';
    const sev = Math.min(5, Math.max(1, Math.round(Number(parsed.severity ?? 3)))) as 1 | 2 | 3 | 4 | 5;
    const deptCode = CATEGORY_TO_DEPARTMENT_CODE[cat];

    return {
      category: cat,
      suggestedTitle:
        typeof parsed.suggestedTitle === 'string' && parsed.suggestedTitle.trim()
          ? parsed.suggestedTitle.trim().slice(0, 120)
          : `${CATEGORY_LABELS[cat]} reported`,
      description:
        typeof parsed.description === 'string' && parsed.description.trim()
          ? parsed.description.trim().slice(0, 1200)
          : 'Please review the image and add any missing details.',
      severity: sev,
      visibleHazards: Array.isArray(parsed.visibleHazards)
        ? parsed.visibleHazards.map(String).slice(0, 5)
        : [],
      suggestedDepartment:
        typeof parsed.suggestedDepartment === 'string' && parsed.suggestedDepartment.trim()
          ? parsed.suggestedDepartment
          : DEPT_NAME_BY_CODE[deptCode] ?? 'Road Department',
      uncertainty:
        typeof parsed.uncertainty === 'string' && parsed.uncertainty.trim()
          ? parsed.uncertainty
          : 'Subsurface conditions and exact physical dimensions cannot be determined from a single photograph.',
      requiresHumanReview: true,
      provider: 'gemini',
      disclaimer:
        'AI-assisted suggestion via Google Gemini. Citizens and officers must verify every field; no exact measurements are inferred.',
    };
  } catch {
    return heuristicClassify(params.hintText, params.filename);
  }
}

export async function analyzeRepairComparison(params: {
  beforeBuffer?: Buffer;
  beforeMime?: string;
  afterBuffer?: Buffer;
  afterMime?: string;
  beforeUrl?: string;
  afterUrl?: string;
  category: string;
  workNotes: string;
}): Promise<RepairVerificationAiResult> {
  const model = getGeminiModel();
  if (!model || !params.beforeBuffer || !params.afterBuffer) {
    const looksMatchedSample =
      Boolean(params.beforeUrl?.includes('drainage-blocked') && params.afterUrl?.includes('drainage-cleaned')) ||
      Boolean(params.beforeUrl?.includes('pothole-before') && params.afterUrl?.includes('pothole-repaired'));

    return {
      assessment: looksMatchedSample ? 'repair_appears_visible' : 'manual_review_required',
      observations: looksMatchedSample
        ? [
            'Comparison asset filenames indicate a paired before/after repair submission.',
            `Field worker notes recorded: "${params.workNotes.slice(0, 120)}".`,
            'Human officer must visually inspect the slider to confirm site match and quality.',
          ]
        : [
            `After-repair photo uploaded with worker note: "${params.workNotes.slice(0, 120)}".`,
            'Gemini Vision API is not configured, so automated pixel comparison was not performed.',
            'Please inspect both photos side-by-side before approving final resolution.',
          ],
      remainingVisibleDamage: [],
      imageClarityNote:
        'Automated image sharpness analysis unavailable in rule-based fallback mode; inspect visually.',
      locationConsistencyNote:
        'Verify curb geometry, landmarks, and timestamps manually to ensure both photos show the same site.',
      requiresHumanApproval: true,
      provider: 'rule_based_fallback',
      disclaimer:
        'Rule-based fallback review only. Only an authorized municipal officer may approve resolution.',
    };
  }

  try {
    const prompt = `You are assisting a municipal officer verify a civic repair (${params.category}).
Image 1 is BEFORE repair. Image 2 is AFTER repair.
Worker note: "${params.workNotes.slice(0, 300)}".
Assess cautiously and return ONLY valid JSON:
{
  "assessment": one of ["repair_appears_visible","possible_incomplete_repair","insufficient_evidence","images_may_show_different_locations","manual_review_required"],
  "observations": array of 2-4 factual sentences,
  "remainingVisibleDamage": array of visible remaining defects if any,
  "imageClarityNote": short sentence,
  "locationConsistencyNote": short sentence comparing background landmarks/curbs,
  "requiresHumanApproval": true
}`;

    const result = await model.generateContent([
      prompt,
      { inlineData: { data: params.beforeBuffer.toString('base64'), mimeType: params.beforeMime ?? 'image/jpeg' } },
      { inlineData: { data: params.afterBuffer.toString('base64'), mimeType: params.afterMime ?? 'image/jpeg' } },
    ]);
    const match = result.response.text().match(/\{[\s\S]*\}/);
    if (!match) throw new Error('Invalid JSON');
    const parsed = JSON.parse(match[0]) as Partial<RepairVerificationAiResult>;
    const allowed = [
      'repair_appears_visible',
      'possible_incomplete_repair',
      'insufficient_evidence',
      'images_may_show_different_locations',
      'manual_review_required',
    ];
    return {
      assessment: allowed.includes(String(parsed.assessment))
        ? (parsed.assessment as RepairVerificationAiResult['assessment'])
        : 'manual_review_required',
      observations: Array.isArray(parsed.observations) ? parsed.observations.map(String).slice(0, 5) : [],
      remainingVisibleDamage: Array.isArray(parsed.remainingVisibleDamage)
        ? parsed.remainingVisibleDamage.map(String).slice(0, 4)
        : [],
      imageClarityNote: String(parsed.imageClarityNote ?? 'Review image clarity directly.'),
      locationConsistencyNote: String(
        parsed.locationConsistencyNote ?? 'Confirm background landmarks match the reported location.'
      ),
      requiresHumanApproval: true,
      provider: 'gemini',
      disclaimer:
        'AI-assisted observation via Google Gemini. Final approval or rejection requires an authorized human reviewer.',
    };
  } catch {
    return {
      assessment: 'manual_review_required',
      observations: [
        'Gemini verification call did not complete; defaulting to mandatory manual officer review.',
        `Worker notes: "${params.workNotes.slice(0, 120)}".`,
      ],
      remainingVisibleDamage: [],
      imageClarityNote: 'Manual visual check required.',
      locationConsistencyNote: 'Manual landmark check required.',
      requiresHumanApproval: true,
      provider: 'rule_based_fallback',
      disclaimer:
        'Fallback triggered due to AI unavailability. Only an authorized municipal officer may approve resolution.',
    };
  }
}

export async function synthesizeCopilotAnswer(
  question: string,
  factualContext: string
): Promise<{ text: string; provider: 'gemini' | 'rule_based_fallback' }> {
  const model = getGeminiModel();
  if (!model) {
    return { text: '', provider: 'rule_based_fallback' };
  }
  try {
    const prompt = `You are CivicSense AI Copilot for authorized Pune municipal officers.
Answer ONLY using the verified JSON data below. NEVER invent statistics or complaint IDs.
Use cautious, factual enterprise prose. Keep under 160 words.
Question: "${question.slice(0, 350)}"
Verified data:
${factualContext.slice(0, 6000)}`;
    const result = await model.generateContent(prompt);
    const txt = result.response.text().trim();
    if (!txt) throw new Error('Empty AI text');
    return { text: txt, provider: 'gemini' };
  } catch {
    return { text: '', provider: 'rule_based_fallback' };
  }
}
