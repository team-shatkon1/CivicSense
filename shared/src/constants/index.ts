import type {
  CityConfig,
  HealthScoreWeights,
  IssueCategory,
  IssueStatus,
  PriorityLevel,
  PriorityWeights,
  SlaTargetsHours,
  WeatherScenario,
} from '../types/index.js';

export const DEFAULT_CITY_CONFIG: CityConfig = {
  cityName: 'Pune',
  state: 'Maharashtra',
  country: 'India',
  center: { lat: 18.5204, lng: 73.8567 },
  defaultZoom: 12,
  demoLabel: 'Demonstration dataset — fictional municipal records for Pune localities',
};

export const ISSUE_CATEGORIES: IssueCategory[] = [
  'pothole',
  'road_damage',
  'garbage_overflow',
  'water_leakage',
  'drainage_blockage',
  'waterlogging',
  'broken_streetlight',
  'damaged_footpath',
  'fallen_tree',
  'open_manhole',
  'other',
];

export const CATEGORY_LABELS: Record<IssueCategory, string> = {
  pothole: 'Pothole',
  road_damage: 'Road Damage',
  garbage_overflow: 'Garbage Overflow',
  water_leakage: 'Water Leakage',
  drainage_blockage: 'Drainage Blockage',
  waterlogging: 'Waterlogging',
  broken_streetlight: 'Broken Streetlight',
  damaged_footpath: 'Damaged Footpath',
  fallen_tree: 'Fallen Tree',
  open_manhole: 'Open Manhole',
  other: 'Other',
};

export const CATEGORY_TO_DEPARTMENT_CODE: Record<IssueCategory, string> = {
  pothole: 'ROADS',
  road_damage: 'ROADS',
  damaged_footpath: 'ROADS',
  garbage_overflow: 'SWM',
  water_leakage: 'WATER',
  drainage_blockage: 'DRAIN',
  waterlogging: 'DRAIN',
  broken_streetlight: 'ELEC',
  fallen_tree: 'GARDEN',
  open_manhole: 'DRAIN',
  other: 'ROADS',
};

export const CATEGORY_WEATHER_SENSITIVITY: Record<IssueCategory, number> = {
  drainage_blockage: 1.0,
  waterlogging: 1.0,
  open_manhole: 0.95,
  pothole: 0.85,
  road_damage: 0.8,
  fallen_tree: 0.9,
  broken_streetlight: 0.65,
  water_leakage: 0.55,
  damaged_footpath: 0.5,
  garbage_overflow: 0.75,
  other: 0.4,
};

export const WEATHER_SCENARIO_CONFIG: Record<
  WeatherScenario,
  {
    label: string;
    rainfallMmPerHr: number;
    humidityPct: number;
    windKmh: number;
    baseExposure: number; // 0..100
    description: string;
  }
> = {
  normal: {
    label: 'Normal Weather',
    rainfallMmPerHr: 0,
    humidityPct: 52,
    windKmh: 9,
    baseExposure: 12,
    description: 'Clear conditions with baseline moisture risk.',
  },
  light: {
    label: 'Light Rainfall',
    rainfallMmPerHr: 6.5,
    humidityPct: 76,
    windKmh: 16,
    baseExposure: 42,
    description: 'Steady light drizzle; drainage silt and potholes begin degrading.',
  },
  heavy: {
    label: 'Heavy Rainfall',
    rainfallMmPerHr: 32,
    humidityPct: 91,
    windKmh: 28,
    baseExposure: 78,
    description: 'Intense monsoon cell; elevated waterlogging and drain overflow risk.',
  },
  extreme: {
    label: 'Extreme Rainfall',
    rainfallMmPerHr: 68,
    humidityPct: 97,
    windKmh: 44,
    baseExposure: 100,
    description: 'Severe cloudburst advisory; emergency corridors and open hazards at maximum exposure.',
  },
};

export const DEFAULT_PRIORITY_WEIGHTS: PriorityWeights = {
  severity: 0.3,
  reportVolume: 0.2,
  populationImpact: 0.15,
  essentialServiceProximity: 0.15,
  weatherExposure: 0.1,
  recurrence: 0.1,
};

export const DEFAULT_SLA_TARGETS_HOURS: SlaTargetsHours = {
  critical: 6,
  high: 24,
  medium: 72,
  low: 168,
};

export const DEFAULT_HEALTH_WEIGHTS: HealthScoreWeights = {
  resolutionPerformance: 0.25,
  slaCompliance: 0.2,
  recurrencePerformance: 0.2,
  criticalIssueBurden: 0.15,
  citizenSatisfaction: 0.1,
  preventiveMaintenance: 0.1,
};

export const SAFETY_OVERRIDE_CATEGORIES: IssueCategory[] = ['open_manhole'];
export const SAFETY_OVERRIDE_KEYWORDS = [
  'exposed wire',
  'live wire',
  'electric shock',
  'electrical hazard',
  'open manhole',
  'missing manhole cover',
  'uncovered manhole',
  'collapsed bridge',
  'gas leak',
  'sinkhole',
];

export const ISSUE_STATUS_LABELS: Record<IssueStatus, string> = {
  reported: 'Reported',
  under_review: 'Under Review',
  assigned: 'Assigned',
  in_progress: 'In Progress',
  awaiting_verification: 'Awaiting Verification',
  resolved: 'Resolved',
  closed: 'Closed',
  rejected: 'Rejected',
  duplicate: 'Duplicate',
  reopened: 'Reopened',
};

export const ACTIVE_ISSUE_STATUSES: IssueStatus[] = [
  'reported',
  'under_review',
  'assigned',
  'in_progress',
  'awaiting_verification',
  'reopened',
];

export const CLOSED_ISSUE_STATUSES: IssueStatus[] = ['resolved', 'closed', 'rejected', 'duplicate'];

export const ALLOWED_STATUS_TRANSITIONS: Record<IssueStatus, IssueStatus[]> = {
  reported: ['under_review', 'assigned', 'rejected', 'duplicate'],
  under_review: ['assigned', 'in_progress', 'rejected', 'duplicate'],
  assigned: ['in_progress', 'under_review', 'rejected', 'duplicate'],
  in_progress: ['awaiting_verification', 'assigned', 'under_review'],
  awaiting_verification: ['resolved', 'in_progress', 'reopened'],
  resolved: ['closed', 'reopened'],
  closed: ['reopened'],
  rejected: ['reopened', 'under_review'],
  duplicate: ['under_review', 'reopened'],
  reopened: ['under_review', 'assigned', 'in_progress'],
};

export const PRIORITY_LABELS: Record<PriorityLevel, string> = {
  critical: 'Critical',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
};

export const DEPARTMENTS_SEED_META = [
  {
    code: 'ROADS',
    name: 'Road Department',
    shortName: 'Roads',
    description: 'Potholes, asphalt resurfacing, footpath maintenance, and corridor repair.',
    contactEmail: 'roads-demo@civicsense.local',
    color: '#0F766E',
  },
  {
    code: 'DRAIN',
    name: 'Drainage Department',
    shortName: 'Drainage',
    description: 'Stormwater drains, desilting, waterlogging mitigation, and manhole safety.',
    contactEmail: 'drainage-demo@civicsense.local',
    color: '#2563EB',
  },
  {
    code: 'SWM',
    name: 'Solid Waste Management',
    shortName: 'Waste',
    description: 'Garbage collection, overflowing bins, and public sanitation sweeps.',
    contactEmail: 'swm-demo@civicsense.local',
    color: '#CA8A04',
  },
  {
    code: 'WATER',
    name: 'Water Supply',
    shortName: 'Water',
    description: 'Pipeline leaks, pressure faults, and municipal water distribution.',
    contactEmail: 'water-demo@civicsense.local',
    color: '#0284C7',
  },
  {
    code: 'ELEC',
    name: 'Electrical Department',
    shortName: 'Electrical',
    description: 'Streetlights, junction boxes, and public lighting safety hazards.',
    contactEmail: 'electrical-demo@civicsense.local',
    color: '#EA580C',
  },
  {
    code: 'GARDEN',
    name: 'Garden & Parks',
    shortName: 'Garden',
    description: 'Fallen tree clearance, pruning hazardous branches, and civic greenery.',
    contactEmail: 'garden-demo@civicsense.local',
    color: '#16A34A',
  },
] as const;

export const DEFAULT_DUPLICATE_RADIUS_METERS = 50;
export const EMERGENCY_CORRIDOR_BUFFER_METERS = 150;
