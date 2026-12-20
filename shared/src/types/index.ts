export type UserRole = 'citizen' | 'officer' | 'worker' | 'admin';

export type IssueCategory =
  | 'pothole'
  | 'road_damage'
  | 'garbage_overflow'
  | 'water_leakage'
  | 'drainage_blockage'
  | 'waterlogging'
  | 'broken_streetlight'
  | 'damaged_footpath'
  | 'fallen_tree'
  | 'open_manhole'
  | 'other';

export type IssueStatus =
  | 'reported'
  | 'under_review'
  | 'assigned'
  | 'in_progress'
  | 'awaiting_verification'
  | 'resolved'
  | 'closed'
  | 'rejected'
  | 'duplicate'
  | 'reopened';

export type PriorityLevel = 'critical' | 'high' | 'medium' | 'low';

export type WeatherScenario = 'normal' | 'light' | 'heavy' | 'extreme';

export type VerificationStatus =
  | 'pending'
  | 'submitted'
  | 'approved'
  | 'rejected'
  | 'needs_more_evidence';

export type DataSourceType =
  | 'citizen_report'
  | 'officer_created'
  | 'preventive_engine'
  | 'demo_seed'
  | 'ai_assisted'
  | 'rule_based_fallback';

export type AssetType =
  | 'hospital'
  | 'school'
  | 'fire_station'
  | 'emergency_corridor'
  | 'drainage_trunk'
  | 'monsoon_zone'
  | 'substation';

export interface GeoPoint {
  type: 'Point';
  coordinates: [number, number]; // [lng, lat]
}

export interface GeoLineString {
  type: 'LineString';
  coordinates: [number, number][]; // [[lng, lat], ...]
}

export interface GeoPolygon {
  type: 'Polygon';
  coordinates: [number, number][][];
}

export interface PriorityWeights {
  severity: number;
  reportVolume: number;
  populationImpact: number;
  essentialServiceProximity: number;
  weatherExposure: number;
  recurrence: number;
}

export interface PriorityFactorDetail {
  raw: number; // 0..100
  weight: number; // 0..1
  weighted: number; // 0..weight*100
  explanation: string;
}

export interface PriorityBreakdown {
  score: number; // 0..100
  level: PriorityLevel;
  safetyOverrideApplied: boolean;
  safetyOverrideReason?: string;
  factors: {
    severity: PriorityFactorDetail;
    reportVolume: PriorityFactorDetail;
    populationImpact: PriorityFactorDetail;
    essentialServiceProximity: PriorityFactorDetail;
    weatherExposure: PriorityFactorDetail;
    recurrence: PriorityFactorDetail;
  };
  plainLanguageSummary: string;
  calculatedAt: string;
  isManualOverride?: boolean;
  manualOverrideReason?: string;
  dataQualityNotes: string[];
}

export interface IssueImage {
  url: string;
  publicId?: string;
  caption?: string;
  uploadedAt: string;
  isSample?: boolean;
  metadataStripped?: boolean;
}

export interface AiAnalysisResult {
  category: IssueCategory;
  suggestedTitle: string;
  description: string;
  severity: 1 | 2 | 3 | 4 | 5;
  visibleHazards: string[];
  suggestedDepartment: string;
  uncertainty: string;
  requiresHumanReview: boolean;
  provider: 'gemini' | 'rule_based_fallback';
  disclaimer: string;
}

export interface RepairVerificationAiResult {
  assessment:
    | 'repair_appears_visible'
    | 'possible_incomplete_repair'
    | 'insufficient_evidence'
    | 'images_may_show_different_locations'
    | 'manual_review_required';
  observations: string[];
  remainingVisibleDamage: string[];
  imageClarityNote: string;
  locationConsistencyNote: string;
  requiresHumanApproval: true;
  provider: 'gemini' | 'rule_based_fallback';
  disclaimer: string;
}

export interface SlaTargetsHours {
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export interface HealthScoreWeights {
  resolutionPerformance: number;
  slaCompliance: number;
  recurrencePerformance: number;
  criticalIssueBurden: number;
  citizenSatisfaction: number;
  preventiveMaintenance: number;
}

export interface CityConfig {
  cityName: string;
  state: string;
  country: string;
  center: { lat: number; lng: number };
  defaultZoom: number;
  demoLabel: string;
}

export interface CopilotMessageResponse {
  answer: string;
  source: 'ai_assisted' | 'deterministic_analytics';
  sourceNote: string;
  generatedAt: string;
  references: Array<{
    complaintId: string;
    issueId: string;
    title: string;
    status: IssueStatus;
    priorityLevel: PriorityLevel;
    priorityScore: number;
    wardName?: string;
    coordinates?: [number, number];
  }>;
  chart?: {
    type: 'bar' | 'line' | 'pie';
    title: string;
    xKey: string;
    series: Array<{ key: string; label: string; color?: string }>;
    data: Array<Record<string, string | number>>;
  };
  suggestedFollowUps: string[];
  pendingAction?: {
    actionType: 'create_preventive_task' | 'flag_escalation';
    description: string;
    payload: Record<string, unknown>;
    requiresConfirmation: true;
  };
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
  meta?: {
    page?: number;
    limit?: number;
    total?: number;
    totalPages?: number;
    isDemo?: boolean;
    [key: string]: unknown;
  };
}
