import bcrypt from 'bcryptjs';
import {
  CATEGORY_TO_DEPARTMENT_CODE,
  DEPARTMENTS_SEED_META,
  DEFAULT_CITY_CONFIG,
  DEFAULT_DUPLICATE_RADIUS_METERS,
  DEFAULT_HEALTH_WEIGHTS,
  DEFAULT_PRIORITY_WEIGHTS,
  DEFAULT_SLA_TARGETS_HOURS,
  WEATHER_SCENARIO_CONFIG,
  calculateDynamicPriority,
  type IssueCategory,
  type IssueStatus,
  type WeatherScenario,
} from '@civicsense/shared';
import {
  Assignment,
  AuditLog,
  CitizenReport,
  ComplaintActivity,
  Department,
  Feedback,
  InfrastructureAsset,
  Issue,
  Notification,
  PreventiveTask,
  PriorityHistory,
  RepairEvidence,
  RiskAssessment,
  Support,
  SystemSettings,
  User,
  Verification,
  Ward,
  WeatherSnapshot,
} from '../models/index.js';
import { generalizeCoords } from '../utils/privacy.js';
import { generateTrackingToken } from '../utils/crypto.js';
import { haversineMeters } from '../services/geospatial/geoService.js';

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeSquarePoly(lng: number, lat: number, halfDeg = 0.0135): { type: 'Polygon'; coordinates: [number, number][][] } {
  // Deterministic organic 8-vertex locality boundary (avoids harsh rectangular grid boxes)
  const seedHash = Math.abs(Math.sin(lng * 1000 + lat * 2000));
  const verts: [number, number][] = [];
  const count = 8;
  for (let i = 0; i < count; i++) {
    const angle = (i / count) * Math.PI * 2 + seedHash * 0.4;
    const jitter = 0.78 + ((Math.sin(angle * 3 + seedHash * 7) + 1) / 2) * 0.42;
    verts.push([
      Math.round((lng + Math.cos(angle) * halfDeg * jitter * 1.08) * 10000) / 10000,
      Math.round((lat + Math.sin(angle) * halfDeg * jitter * 0.94) * 10000) / 10000,
    ]);
  }
  verts.push(verts[0]);
  return { type: 'Polygon', coordinates: [verts] };
}

const PUNE_WARDS = [
  { code: 'W-KOT', name: 'Kothrud', zone: 'West Zone', lng: 73.8077, lat: 18.5074, pop: 185000, area: 8.2, drainVuln: 52, risk: 'moderate' as const },
  { code: 'W-SHI', name: 'Shivajinagar', zone: 'Central Zone', lng: 73.8475, lat: 18.5308, pop: 142000, area: 6.4, drainVuln: 64, risk: 'high' as const },
  { code: 'W-HAD', name: 'Hadapsar', zone: 'East Zone', lng: 73.926, lat: 18.5089, pop: 240000, area: 12.1, drainVuln: 74, risk: 'high' as const },
  { code: 'W-BAN', name: 'Baner', zone: 'North-West Zone', lng: 73.7868, lat: 18.559, pop: 128000, area: 7.5, drainVuln: 62, risk: 'high' as const },
  { code: 'W-AUN', name: 'Aundh', zone: 'North-West Zone', lng: 73.8077, lat: 18.558, pop: 112000, area: 5.9, drainVuln: 44, risk: 'low' as const },
  { code: 'W-KAT', name: 'Katraj', zone: 'South Zone', lng: 73.8588, lat: 18.4575, pop: 196000, area: 9.8, drainVuln: 88, risk: 'severe' as const },
  { code: 'W-SWA', name: 'Swargate', zone: 'Central Zone', lng: 73.8567, lat: 18.5018, pop: 134000, area: 5.1, drainVuln: 71, risk: 'high' as const },
  { code: 'W-KOR', name: 'Koregaon Park', zone: 'East Zone', lng: 73.8937, lat: 18.5362, pop: 84000, area: 4.8, drainVuln: 36, risk: 'low' as const },
  { code: 'W-VIM', name: 'Viman Nagar', zone: 'North-East Zone', lng: 73.9143, lat: 18.5679, pop: 139000, area: 6.7, drainVuln: 55, risk: 'moderate' as const },
  { code: 'W-SIN', name: 'Sinhagad Road', zone: 'South-West Zone', lng: 73.829, lat: 18.4765, pop: 175000, area: 8.9, drainVuln: 82, risk: 'severe' as const },
];

const SAMPLE_IMAGES: Record<IssueCategory, string[]> = {
  drainage_blockage: ['/samples/drainage-blocked-before.jpg'],
  waterlogging: ['/samples/waterlogging.jpg'],
  pothole: ['/samples/pothole-before.jpg'],
  road_damage: ['/samples/pothole-before.jpg'],
  garbage_overflow: ['/samples/garbage-overflow.jpg'],
  open_manhole: ['/samples/open-manhole.jpg'],
  broken_streetlight: ['/samples/broken-streetlight.jpg'],
  water_leakage: ['/samples/waterlogging.jpg'],
  damaged_footpath: ['/samples/pothole-before.jpg'],
  fallen_tree: ['/samples/broken-streetlight.jpg'],
  other: ['/samples/pothole-before.jpg'],
};

const ISSUE_TEMPLATES: Record<IssueCategory, Array<{ title: string; desc: string; sev: number }>> = {
  pothole: [
    { title: 'Deep asphalt pothole on main carriageway', desc: 'Large broken patch causing vehicles and two-wheelers to swerve abruptly during peak hours.', sev: 4 },
    { title: 'Cluster of monsoon potholes near junction', desc: 'Multiple surface craters expanding after recent water stagnation along turning lane.', sev: 3 },
  ],
  road_damage: [
    { title: 'Ravelled tarmac and cracked road shoulder', desc: 'Deteriorated bitumen stretch approximately 15m wide affecting commuter bus lane.', sev: 3 },
    { title: 'Sunken asphalt strip after utility trench', desc: 'Improperly compacted patch settled lower than surrounding pavement surface.', sev: 4 },
  ],
  drainage_blockage: [
    { title: 'Stormwater drain grate choked with silt & debris', desc: 'Accumulated leaves, plastic wrappers, and construction silt obstructing inflow beside curb.', sev: 4 },
    { title: 'Overflowing roadside nala culvert inlet', desc: 'Slow drainage outflow leaving dark stagnant rainwater along pedestrian crossing.', sev: 4 },
  ],
  waterlogging: [
    { title: 'Persistent waterlogging across intersection', desc: 'Standing rainwater pools along the left lane impeding traffic flow and hiding curb edges.', sev: 4 },
    { title: 'Ankle-deep pooling near bus stop bay', desc: 'Commuters unable to board safely due to trapped rainwater on uneven pavement.', sev: 3 },
  ],
  garbage_overflow: [
    { title: 'Overflowing community waste container', desc: 'Refuse spilled onto interlocking paver footpath attracting strays and blocking walk path.', sev: 3 },
    { title: 'Uncollected roadside dump near drain', desc: 'Mixed household waste stacked adjacent to stormwater grate risking blockage in rain.', sev: 3 },
  ],
  water_leakage: [
    { title: 'Potable water pipeline seepage near curb', desc: 'Steady trickle saturating adjacent asphalt sub-base continuously through morning supply.', sev: 3 },
    { title: 'Valve chamber leak flooding footpath edge', desc: 'Clean water pooling around junction valve weakening road border.', sev: 3 },
  ],
  broken_streetlight: [
    { title: 'Unlit streetlight pole along evening walkway', desc: 'Luminaires dark for three consecutive nights creating poor visibility for pedestrians.', sev: 3 },
    { title: 'Cracked luminaire housing flickering intermittently', desc: 'Damaged glass cover requires electrical safety check before monsoon showers.', sev: 3 },
  ],
  damaged_footpath: [
    { title: 'Dislodged footpath paver blocks', desc: 'Uneven sidewalk tiles creating tripping risk near school crossing.', sev: 2 },
    { title: 'Broken concrete curb ramp', desc: 'Wheelchair and senior pedestrian ramp cracked along edge.', sev: 2 },
  ],
  fallen_tree: [
    { title: 'Large broken branch blocking left lane', desc: 'Tree limb overhanging roadway following gusty winds; partial obstruction reported.', sev: 4 },
    { title: 'Uprooted sapling resting on footpath', desc: 'Needs Garden & Parks clearance to restore pedestrian access.', sev: 2 },
  ],
  open_manhole: [
    { title: 'Uncovered circular manhole on road lane', desc: 'Missing concrete cover creating severe fall hazard for motorists and pedestrians.', sev: 5 },
  ],
  other: [
    { title: 'Damaged roadside bollard and divider sign', desc: 'Reflective lane marker knocked askew near turning median.', sev: 2 },
  ],
};

export const DEMO_ACCOUNTS = {
  admin: { email: 'admin@civicsense.demo', name: 'Ananya Deshmukh (Admin)' },
  officer: { email: 'officer@civicsense.demo', name: 'Rajesh Kulkarni (Officer)' },
  worker: { email: 'worker@civicsense.demo', name: 'Sandeep Jadhav (Field Worker)' },
  citizen: { email: 'citizen@civicsense.demo', name: 'Priya Nair (Citizen)' },
} as const;

export const DEMO_PASSWORD = process.env.DEMO_ACCOUNT_PASSWORD ?? 'CivicSense!2026';

export async function clearAllCollections() {
  await Promise.all([
    User.deleteMany({}),
    Department.deleteMany({}),
    Ward.deleteMany({}),
    Issue.deleteMany({}),
    CitizenReport.deleteMany({}),
    Support.deleteMany({}),
    ComplaintActivity.deleteMany({}),
    Assignment.deleteMany({}),
    Notification.deleteMany({}),
    RepairEvidence.deleteMany({}),
    Verification.deleteMany({}),
    Feedback.deleteMany({}),
    InfrastructureAsset.deleteMany({}),
    RiskAssessment.deleteMany({}),
    WeatherSnapshot.deleteMany({}),
    PriorityHistory.deleteMany({}),
    PreventiveTask.deleteMany({}),
    AuditLog.deleteMany({}),
    SystemSettings.deleteMany({}),
  ]);
}

export async function seedDatabase(options: { reset?: boolean } = {}) {
  const existingUsers = await User.countDocuments({});
  if (existingUsers > 0 && !options.reset) {
    console.log(`[seed] Database already contains ${existingUsers} users. Skipping seed (use --reset to rebuild).`);
    return { skipped: true };
  }

  if (options.reset) {
    console.log('[seed] Resetting all collections...');
    await clearAllCollections();
  }

  const rand = mulberry32(20261221);
  const pick = <T,>(arr: readonly T[]): T => arr[Math.floor(rand() * arr.length)];
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;
  const hourMs = 3600 * 1000;

  // 1. System Settings
  await SystemSettings.create({
    key: 'global',
    cityConfig: DEFAULT_CITY_CONFIG,
    priorityWeights: DEFAULT_PRIORITY_WEIGHTS,
    slaTargetsHours: DEFAULT_SLA_TARGETS_HOURS,
    healthScoreWeights: DEFAULT_HEALTH_WEIGHTS,
    duplicateRadiusMeters: DEFAULT_DUPLICATE_RADIUS_METERS,
    safetyOverrideEnabled: true,
    safetyOverrideFloor: 84,
    activeWeatherScenario: 'normal',
    weatherMode: 'simulation',
    demoBannerEnabled: true,
  });

  // 2. Departments
  const deptDocs = await Department.insertMany(
    DEPARTMENTS_SEED_META.map((d) => ({ ...d, isActive: true, isDemo: true }))
  );
  const deptByCode = new Map<string, (typeof deptDocs)[number]>(deptDocs.map((d) => [d.code, d]));

  // 3. Wards
  const wardDocs = await Ward.insertMany(
    PUNE_WARDS.map((w) => ({
      code: w.code,
      name: w.name,
      zone: w.zone,
      center: { type: 'Point', coordinates: [w.lng, w.lat] },
      boundary: makeSquarePoly(w.lng, w.lat, 0.0145),
      populationEstimate: w.pop,
      populationSource: 'Approximate demonstration estimate (not official census figure)',
      areaSqKm: w.area,
      drainageVulnerability: w.drainVuln,
      monsoonRiskLevel: w.risk,
      isDemo: true,
    }))
  );
  const wardByCode = new Map(wardDocs.map((w) => [w.code, w]));

  // 4. Infrastructure Assets (Hospitals, Fire Stations, Schools, Emergency Corridors)
  const assetDefs = [
    { name: 'Bharati Hospital & Medical Centre', type: 'hospital', lng: 73.8581, lat: 18.4583, ward: 'W-KAT', desc: 'Major South Pune tertiary care hospital (simulated corridor anchor).' },
    { name: 'Sassoon General Hospital', type: 'hospital', lng: 73.8712, lat: 18.5268, ward: 'W-SHI', desc: 'Central public hospital complex.' },
    { name: 'Sahyadri Super Speciality Hospital', type: 'hospital', lng: 73.8355, lat: 18.5162, ward: 'W-SHI', desc: 'Emergency trauma facility serving Central/West Pune.' },
    { name: 'Noble Hospital Hadapsar', type: 'hospital', lng: 73.9278, lat: 18.5048, ward: 'W-HAD', desc: 'East Pune emergency & critical care hospital.' },
    { name: 'Jupiter / Manipal Corridor Hospital', type: 'hospital', lng: 73.7924, lat: 18.5621, ward: 'W-BAN', desc: 'North-West Pune tertiary care anchor.' },
    { name: 'Jehangir Hospital', type: 'hospital', lng: 73.8794, lat: 18.5305, ward: 'W-KOR', desc: 'Multi-speciality hospital near station.' },
    { name: 'Central Fire Brigade, Swargate', type: 'fire_station', lng: 73.8594, lat: 18.5042, ward: 'W-SWA', desc: 'Primary fire response station.' },
    { name: 'Katraj Fire Station', type: 'fire_station', lng: 73.8615, lat: 18.4548, ward: 'W-KAT', desc: 'South Pune fire & rescue unit.' },
    { name: 'Kothrud Fire Station', type: 'fire_station', lng: 73.8098, lat: 18.5045, ward: 'W-KOT', desc: 'West Pune fire response unit.' },
    { name: 'Aundh Fire Station', type: 'fire_station', lng: 73.8124, lat: 18.5561, ward: 'W-AUN', desc: 'North-West fire station.' },
    { name: 'Abhinav Vidyalaya Kothrud', type: 'school', lng: 73.8152, lat: 18.5112, ward: 'W-KOT', desc: 'High footfall school zone.' },
    { name: 'Symbiosis Campus Viman Nagar', type: 'school', lng: 73.9165, lat: 18.5665, ward: 'W-VIM', desc: 'Major academic pedestrian corridor.' },
    { name: 'Katraj Stormwater Trunk Substation', type: 'drainage_trunk', lng: 73.8576, lat: 18.4596, ward: 'W-KAT', desc: 'Primary monsoon runoff outfall node.' },
    { name: 'Sinhagad Road Low-Lying Monsoon Basin', type: 'monsoon_zone', lng: 73.8295, lat: 18.4772, ward: 'W-SIN', desc: 'Historically waterlogging-prone stretch.' },
  ] as const;

  const pointAssets = await InfrastructureAsset.insertMany(
    assetDefs.map((a) => ({
      name: a.name,
      type: a.type,
      location: { type: 'Point', coordinates: [a.lng, a.lat] },
      wardId: wardByCode.get(a.ward)?._id,
      description: a.desc,
      metadata: { monsoonRiskNote: a.type === 'monsoon_zone' || a.type === 'drainage_trunk' ? 'Elevated runoff sensitivity during >20mm/hr rain' : undefined },
      isDemo: true,
    }))
  );

  const corridorDefs = [
    {
      name: 'Katraj Hospital – Swargate Emergency Corridor',
      ward: 'W-KAT',
      coords: [
        [73.8582, 18.4515],
        [73.8588, 18.4578],
        [73.8584, 18.4725],
        [73.8571, 18.4885],
        [73.8569, 18.5021],
      ] as [number, number][],
      alt: 'Alternate simulated bypass: Satara Road parallel service lane via Bibwewadi.',
    },
    {
      name: 'JM Road – Sassoon Trauma Corridor',
      ward: 'W-SHI',
      coords: [
        [73.836, 18.5162],
        [73.8415, 18.5236],
        [73.8525, 18.5262],
        [73.8645, 18.5271],
        [73.8712, 18.5268],
      ] as [number, number][],
      alt: 'Alternate simulated bypass: FC Road northbound toward Sancheti flyover.',
    },
    {
      name: 'Hadapsar – Noble Hospital Arterial Corridor',
      ward: 'W-HAD',
      coords: [
        [73.9112, 18.5095],
        [73.9205, 18.5082],
        [73.9278, 18.5048],
        [73.9385, 18.5025],
      ] as [number, number][],
      alt: 'Alternate simulated bypass: Magarpatta inner ring connector.',
    },
  ];

  const corridorAssets = await InfrastructureAsset.insertMany(
    corridorDefs.map((c) => ({
      name: c.name,
      type: 'emergency_corridor',
      corridorLine: { type: 'LineString', coordinates: c.coords },
      wardId: wardByCode.get(c.ward)?._id,
      description: 'Simulated designated emergency response route for demonstration analysis only.',
      metadata: {
        simulatedRoute: true,
        emergencyBufferMeters: 160,
        alternativeRouteNote: c.alt,
      },
      isDemo: true,
    }))
  );

  // 5. Weather Snapshots (all 4 scenarios)
  await WeatherSnapshot.insertMany(
    (['normal', 'light', 'heavy', 'extreme'] as WeatherScenario[]).map((sc) => ({
      cityName: 'Pune',
      scenario: sc,
      source: 'demo_simulation',
      temperatureC: sc === 'extreme' ? 23 : sc === 'heavy' ? 24 : sc === 'light' ? 26 : 30,
      humidityPct: WEATHER_SCENARIO_CONFIG[sc].humidityPct,
      rainfallMmPerHr: WEATHER_SCENARIO_CONFIG[sc].rainfallMmPerHr,
      windKmh: WEATHER_SCENARIO_CONFIG[sc].windKmh,
      conditionLabel: WEATHER_SCENARIO_CONFIG[sc].label,
      advisory: WEATHER_SCENARIO_CONFIG[sc].description,
      isSimulation: true,
    }))
  );

  // 6. Users (1 admin, 5 officers, 15 workers, 40 citizens = 61 users)
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const adminUser = await User.create({
    name: DEMO_ACCOUNTS.admin.name,
    email: DEMO_ACCOUNTS.admin.email,
    passwordHash,
    role: 'admin',
    phone: '+91-20-5550-0001',
    locality: 'Shivajinagar',
    wardId: wardByCode.get('W-SHI')?._id,
    isDemo: true,
    demoSlot: 'admin',
  });

  const officerNames = [
    { name: DEMO_ACCOUNTS.officer.name, email: DEMO_ACCOUNTS.officer.email, ward: 'W-KAT', demoSlot: 'officer' as const },
    { name: 'Meera Joshi', email: 'meera.officer@civicsense.demo', ward: 'W-SHI' },
    { name: 'Vikram Pawar', email: 'vikram.officer@civicsense.demo', ward: 'W-HAD' },
    { name: 'Neha Gokhale', email: 'neha.officer@civicsense.demo', ward: 'W-BAN' },
    { name: 'Rohan Chitale', email: 'rohan.officer@civicsense.demo', ward: 'W-SIN' },
  ];
  const officerUsers = await User.insertMany(
    officerNames.map((o) => ({
      name: o.name,
      email: o.email,
      passwordHash,
      role: 'officer',
      phone: '+91-20-5550-0100',
      wardId: wardByCode.get(o.ward)?._id,
      isDemo: true,
      demoSlot: o.demoSlot,
    }))
  );

  const workerNames = [
    'Sandeep Jadhav', 'Mahesh Shinde', 'Prakash More', 'Sunil Bhosale', 'Ganesh Kadam',
    'Ramesh Gaikwad', 'Deepak Sawant', 'Santosh Salunkhe', 'Vijay Chavan', 'Nitin Patil',
    'Kiran Nikam', 'Sachin Mane', 'Tushar Thorat', 'Ashok Londhe', 'Vinod Kamble',
  ];
  const workerDeptCodes = ['DRAIN', 'ROADS', 'SWM', 'WATER', 'ELEC', 'GARDEN'];
  const workerUsers = await User.insertMany(
    workerNames.map((name, idx) => ({
      name: idx === 0 ? DEMO_ACCOUNTS.worker.name : name,
      email: idx === 0 ? DEMO_ACCOUNTS.worker.email : `worker${idx + 1}@civicsense.demo`,
      passwordHash,
      role: 'worker',
      phone: `+91-98000-${String(10000 + idx).slice(-5)}`,
      departmentId: deptByCode.get(workerDeptCodes[idx % workerDeptCodes.length])?._id,
      wardId: wardDocs[idx % wardDocs.length]._id,
      isDemo: true,
      demoSlot: idx === 0 ? 'worker' : undefined,
    }))
  );

  const citizenFirst = [
    'Priya', 'Amit', 'Sneha', 'Rahul', 'Pooja', 'Siddharth', 'Tanvi', 'Karan',
    'Aishwarya', 'Omkar', 'Rutuja', 'Nikhil', 'Minal', 'Abhishek', 'Shruti', 'Pranav',
    'Swati', 'Gaurav', 'Aditi', 'Vivek',
  ];
  const citizenLast = ['Nair', 'Kulkarni', 'Desai', 'Patil', 'Joshi', 'Phadke', 'Kale', 'Apte', 'Bhat', 'Rao'];
  const citizenUsers = await User.insertMany(
    Array.from({ length: 40 }).map((_, idx) => ({
      name:
        idx === 0
          ? DEMO_ACCOUNTS.citizen.name
          : `${citizenFirst[idx % citizenFirst.length]} ${citizenLast[(idx * 3) % citizenLast.length]}`,
      email: idx === 0 ? DEMO_ACCOUNTS.citizen.email : `citizen${idx + 1}@civicsense.demo`,
      passwordHash,
      role: 'citizen',
      locality: wardDocs[idx % wardDocs.length].name,
      wardId: wardDocs[idx % wardDocs.length]._id,
      isDemo: true,
      demoSlot: idx === 0 ? 'citizen' : undefined,
    }))
  );

  // Assign dept heads
  for (let i = 0; i < deptDocs.length; i++) {
    deptDocs[i].headOfficerId = officerUsers[i % officerUsers.length]._id;
    await deptDocs[i].save();
  }

  // Helper to compute nearest hospital/fire/school for seeded records
  function nearestAssetFor(lng: number, lat: number) {
    let best: { assetId: typeof pointAssets[0]['_id']; name: string; type: string; distanceMeters: number } | undefined;
    for (const a of pointAssets) {
      if (!a.location?.coordinates || !['hospital', 'fire_station', 'school'].includes(a.type)) continue;
      const d = haversineMeters(lng, lat, a.location.coordinates[0], a.location.coordinates[1]);
      if (!best || d < best.distanceMeters) {
        best = { assetId: a._id, name: a.name, type: a.type, distanceMeters: d };
      }
    }
    return best;
  }

  function corridorFor(lng: number, lat: number) {
    let best: { corridorName: string; distanceMeters: number; isAffected: boolean } | undefined;
    for (const c of corridorAssets) {
      const pts = c.corridorLine?.coordinates ?? [];
      for (const p of pts) {
        const d = haversineMeters(lng, lat, p[0], p[1]);
        if (!best || d < best.distanceMeters) {
          best = { corridorName: c.name, distanceMeters: d, isAffected: d <= 200 };
        }
      }
    }
    return best;
  }

  async function buildIssue(params: {
    complaintId: string;
    title: string;
    description: string;
    category: IssueCategory;
    severity: number;
    lng: number;
    lat: number;
    address: string;
    landmark?: string;
    wardCode: string;
    status: IssueStatus;
    supportCount: number;
    createdDaysAgo: number;
    resolvedHoursLater?: number;
    images: string[];
    nearbyCount90d: number;
    electricalHazardFlag?: boolean;
    assignedWorker?: typeof workerUsers[0];
    storyTag?: string;
    verificationStatus?: 'pending' | 'submitted' | 'approved' | 'rejected' | 'needs_more_evidence';
    creatorIdx?: number;
  }) {
    const ward = wardByCode.get(params.wardCode)!;
    const dept = deptByCode.get(CATEGORY_TO_DEPARTMENT_CODE[params.category])!;
    const createdAt = new Date(now - params.createdDaysAgo * dayMs);
    const nearest = nearestAssetFor(params.lng, params.lat);
    const corridor = corridorFor(params.lng, params.lat);
    const estPop = Math.round(ward.populationEstimate! * (corridor?.isAffected ? 0.042 : 0.018));

    const breakdown = calculateDynamicPriority({
      severity: params.severity,
      uniqueSupportCount: params.supportCount,
      category: params.category,
      title: params.title,
      description: params.description,
      electricalHazardFlag: params.electricalHazardFlag,
      estimatedPopulationAffected: estPop,
      populationDataAvailable: true,
      nearestEssentialServiceMeters: nearest?.distanceMeters ?? null,
      nearestEssentialServiceType: corridor?.isAffected ? 'emergency_corridor' : nearest?.type,
      nearestEssentialServiceName: corridor?.isAffected ? corridor.corridorName : nearest?.name,
      weatherScenario: 'normal',
      nearbyRecurringCount: params.nearbyCount90d,
    });

    const slaHours = DEFAULT_SLA_TARGETS_HOURS[breakdown.level];
    const slaDeadline = new Date(createdAt.getTime() + slaHours * hourMs);
    const isResolved = ['resolved', 'closed'].includes(params.status);
    const resolvedAt = isResolved
      ? params.storyTag === 'resolved_today_showcase'
        ? new Date(now - 5 * 60 * 1000)
        : new Date(Math.min(now - 2 * hourMs, createdAt.getTime() + (params.resolvedHoursLater ?? slaHours * 0.72) * hourMs))
      : undefined;
    const slaBreached = isResolved
      ? Boolean(resolvedAt && resolvedAt.getTime() > slaDeadline.getTime())
      : ['rejected', 'duplicate'].includes(params.status)
        ? false
        : slaDeadline.getTime() < now;

    const creator = citizenUsers[params.creatorIdx ?? Math.floor(rand() * citizenUsers.length)];
    const worker =
      params.assignedWorker ??
      (['assigned', 'in_progress', 'awaiting_verification', 'resolved', 'closed'].includes(params.status)
        ? workerUsers.find((w) => String(w.departmentId) === String(dept._id)) ?? workerUsers[0]
        : undefined);

    const issue = await Issue.create({
      complaintId: params.complaintId,
      trackingToken: generateTrackingToken(),
      title: params.title,
      description: params.description,
      category: params.category,
      location: { type: 'Point', coordinates: [params.lng, params.lat] },
      publicLocation: { type: 'Point', coordinates: generalizeCoords(params.lng, params.lat) },
      address: params.address,
      landmark: params.landmark,
      wardId: ward._id,
      wardName: ward.name,
      images: params.images.map((url) => ({
        url,
        caption: 'Demonstration civic sample photograph',
        uploadedAt: createdAt.toISOString(),
        isSample: true,
        metadataStripped: true,
      })),
      severity: params.severity,
      priorityScore: breakdown.score,
      priorityLevel: breakdown.level,
      priorityBreakdown: breakdown,
      electricalHazardFlag: Boolean(params.electricalHazardFlag),
      uniqueSupportCount: params.supportCount,
      status: params.status,
      departmentId: dept._id,
      assignedWorkerId: worker?._id,
      createdBy: creator._id,
      isAnonymousPublic: true,
      assignedAt: worker ? new Date(createdAt.getTime() + 1.5 * hourMs) : undefined,
      inProgressAt: ['in_progress', 'awaiting_verification', 'resolved', 'closed'].includes(params.status)
        ? new Date(createdAt.getTime() + 3.5 * hourMs)
        : undefined,
      resolvedAt,
      closedAt: params.status === 'closed' && resolvedAt ? new Date(resolvedAt.getTime() + 12 * hourMs) : undefined,
      slaDeadline,
      slaHours,
      slaBreached,
      escalationLevel: slaBreached && !isResolved ? (breakdown.level === 'critical' ? 2 : 1) : 0,
      recurrenceInformation: {
        nearbyCount90d: params.nearbyCount90d,
        isRecurring: params.nearbyCount90d >= 2,
        lastSimilarDate: params.nearbyCount90d > 0 ? new Date(createdAt.getTime() - 18 * dayMs) : undefined,
        relatedIssueIds: [],
        clusterKey: `${ward.name}-${params.category}`,
      },
      nearestEssentialService: nearest,
      emergencyCorridorImpact: corridor,
      estimatedPopulationAffected: estPop,
      verificationStatus: params.verificationStatus ?? (isResolved ? 'approved' : params.status === 'awaiting_verification' ? 'submitted' : 'pending'),
      storyTag: params.storyTag,
      dataSource: 'demo_seed',
      isDemo: true,
      createdAt,
      updatedAt: resolvedAt ?? createdAt,
    });

    // Unique Support docs
    const supporters = new Set<string>([String(creator._id)]);
    const supportDocs = [{ issueId: issue._id, userId: creator._id, isDemo: true, createdAt }];
    let attempts = 0;
    while (supporters.size < Math.min(params.supportCount, citizenUsers.length) && attempts < 80) {
      attempts++;
      const c = citizenUsers[(idxOffset(attempts) + params.supportCount) % citizenUsers.length];
      if (supporters.has(String(c._id))) continue;
      // Leave demo citizen (index 0) free to support signature story #1 during hackathon presentation!
      if (params.storyTag === 'katraj_hospital_drain' && c.email === DEMO_ACCOUNTS.citizen.email) continue;
      supporters.add(String(c._id));
      supportDocs.push({ issueId: issue._id, userId: c._id, isDemo: true, createdAt });
    }
    await Support.insertMany(supportDocs, { ordered: false }).catch(() => {});

    // Initial activity & priority history
    const acts: Array<Record<string, unknown>> = [
      {
        issueId: issue._id,
        actorId: creator._id,
        actorName: 'Citizen Reporter',
        actorRole: 'citizen',
        action: 'Complaint Submitted',
        newStatus: 'reported',
        note: params.description,
        isPublicVisible: true,
        createdAt,
      },
    ];
    if (worker) {
      acts.push({
        issueId: issue._id,
        actorId: officerUsers[0]._id,
        actorName: officerUsers[0].name,
        actorRole: 'officer',
        action: 'Assigned to Field Worker',
        previousStatus: 'reported',
        newStatus: 'assigned',
        note: `Routed to ${dept.name} — ${worker.name}.`,
        isPublicVisible: true,
        createdAt: new Date(createdAt.getTime() + 1.5 * hourMs),
      });
    }
    if (isResolved && resolvedAt) {
      acts.push({
        issueId: issue._id,
        actorId: officerUsers[0]._id,
        actorName: officerUsers[0].name,
        actorRole: 'officer',
        action: 'Repair Verified & Resolved',
        previousStatus: 'awaiting_verification',
        newStatus: 'resolved',
        note: 'Field evidence reviewed and approved by municipal officer.',
        isPublicVisible: true,
        createdAt: resolvedAt,
      });
    }
    await ComplaintActivity.insertMany(acts);

    await PriorityHistory.create({
      issueId: issue._id,
      previousScore: Math.max(20, breakdown.score - 6),
      newScore: breakdown.score,
      previousLevel: breakdown.level,
      newLevel: breakdown.level,
      reason: 'Initial dynamic priority calculated from hazard severity, proximity, weather, and recurrence.',
      triggerType: 'initial',
      breakdownSnapshot: breakdown,
      createdAt,
    });

    if (worker && !isResolved && params.status !== 'reported' && params.status !== 'under_review') {
      await Assignment.create({
        issueId: issue._id,
        departmentId: dept._id,
        workerId: worker._id,
        assignedBy: officerUsers[0]._id,
        status: params.status === 'in_progress' ? 'in_progress' : 'active',
        note: `Demo assignment for ${dept.shortName} team.`,
        dueAt: slaDeadline,
        isDemo: true,
      });
    }

    return issue;
  }

  function idxOffset(n: number) {
    return (n * 7 + 3) % citizenUsers.length;
  }

  // ── 7. SIGNATURE STORY ISSUES ────────────────────────────────────────────────
  // Story 1: Recurring drainage blockage near Bharati Hospital, Katraj (starts HIGH ~72; +1 support -> ~74; Heavy Rainfall -> CRITICAL >=80!)
  const katrajDrain = await buildIssue({
    complaintId: 'CS-PNQ-2026-900101',
    title: 'Recurring stormwater drain blockage outside Bharati Hospital gate',
    description:
      'Roadside stormwater grating is heavily clogged with silt and plastic debris right next to the ambulance entry lane. Stagnant runoff pools during showers.',
    category: 'drainage_blockage',
    severity: 4,
    lng: 73.8586,
    lat: 18.4581,
    address: 'Bharati Vidyapeeth Hospital Road, Katraj, Pune',
    landmark: 'Bharati Hospital Emergency Gate',
    wardCode: 'W-KAT',
    status: 'under_review',
    supportCount: 2,
    createdDaysAgo: 0.4,
    images: ['/samples/drainage-blocked-before.jpg'],
    nearbyCount90d: 5,
    storyTag: 'katraj_hospital_drain',
    creatorIdx: 3,
  });

  // 5 real nearby historical/active Katraj drainage & waterlogging incidents within 300m
  // so geospatial recurrence ($nearSphere) matches naturally AND root-cause links them!
  await buildIssue({
    complaintId: 'CS-PNQ-2026-900112',
    title: 'Previous drain grating overflow near Bharati Hospital entrance',
    description: 'Choked curb inlet cleared 24 days ago; silt returned after light showers.',
    category: 'drainage_blockage',
    severity: 3,
    lng: 73.8583,
    lat: 18.4584,
    address: 'Hospital Gate Service Curb, Katraj, Pune',
    landmark: 'Bharati Hospital Gate 2',
    wardCode: 'W-KAT',
    status: 'resolved',
    supportCount: 4,
    createdDaysAgo: 24,
    resolvedHoursLater: 20,
    images: ['/samples/drainage-blocked-before.jpg'],
    nearbyCount90d: 3,
    creatorIdx: 8,
  });

  await buildIssue({
    complaintId: 'CS-PNQ-2026-900113',
    title: 'Recurrent culvert blockage along Katraj ambulance lane',
    description: 'Silt deposit reduced outflow capacity along southern approach.',
    category: 'drainage_blockage',
    severity: 4,
    lng: 73.8589,
    lat: 18.4578,
    address: 'Bharati Hospital South Curb, Katraj, Pune',
    landmark: 'Hospital Ambulance Turn',
    wardCode: 'W-KAT',
    status: 'closed',
    supportCount: 5,
    createdDaysAgo: 42,
    resolvedHoursLater: 18,
    images: ['/samples/drainage-blocked-before.jpg'],
    nearbyCount90d: 4,
    creatorIdx: 9,
  });

  await buildIssue({
    complaintId: 'CS-PNQ-2026-900114',
    title: 'Stagnant stormwater pool outside Katraj medical wing',
    description: 'Repeated rain pooling recorded earlier this quarter beside emergency exit.',
    category: 'waterlogging',
    severity: 3,
    lng: 73.8581,
    lat: 18.4579,
    address: 'Medical Wing Road, Katraj, Pune',
    landmark: 'Katraj Emergency Wing',
    wardCode: 'W-KAT',
    status: 'resolved',
    supportCount: 3,
    createdDaysAgo: 58,
    resolvedHoursLater: 26,
    images: ['/samples/waterlogging.jpg'],
    nearbyCount90d: 3,
    creatorIdx: 10,
  });

  await buildIssue({
    complaintId: 'CS-PNQ-2026-900115',
    title: 'Sunken drain chamber rim collecting rain runoff',
    description: 'Recurring drainage grate depression flagged during past monsoon sweep.',
    category: 'drainage_blockage',
    severity: 3,
    lng: 73.8585,
    lat: 18.4586,
    address: 'Katraj Link Road, Near Pharmacy Strip, Pune',
    landmark: 'Bharati Medical Junction',
    wardCode: 'W-KAT',
    status: 'resolved',
    supportCount: 4,
    createdDaysAgo: 66,
    resolvedHoursLater: 30,
    images: ['/samples/drainage-blocked-before.jpg'],
    nearbyCount90d: 2,
    creatorIdx: 11,
  });

  // Linked Katraj root-cause neighbours (garbage -> drain -> waterlogging)
  await buildIssue({
    complaintId: 'CS-PNQ-2026-900110',
    title: 'Overflowing roadside garbage bin upstream of Katraj drain',
    description: 'Plastic wrappers and spilled waste accumulating along the curb upstream from Bharati Hospital drain inlet.',
    category: 'garbage_overflow',
    severity: 3,
    lng: 73.8579,
    lat: 18.459,
    address: 'Katraj Dairy Link Lane, Katraj, Pune',
    landmark: 'Katraj Hospital Signal',
    wardCode: 'W-KAT',
    status: 'assigned',
    supportCount: 4,
    createdDaysAgo: 5,
    images: ['/samples/garbage-overflow.jpg'],
    nearbyCount90d: 2,
    creatorIdx: 5,
  });

  await buildIssue({
    complaintId: 'CS-PNQ-2026-900111',
    title: 'Monsoon waterlogging pocket along Katraj ambulance lane',
    description: 'Standing rainwater spreads across the left lane after short downpours near the hospital junction.',
    category: 'waterlogging',
    severity: 4,
    lng: 73.8592,
    lat: 18.4573,
    address: 'Satara Road Service Lane, Katraj, Pune',
    landmark: 'Near Katraj Bus Stop',
    wardCode: 'W-KAT',
    status: 'reported',
    supportCount: 5,
    createdDaysAgo: 12,
    images: ['/samples/waterlogging.jpg'],
    nearbyCount90d: 4,
    creatorIdx: 7,
  });

  // Story 2: Single-report Open Manhole Safety Override on JM Road, Shivajinagar
  await buildIssue({
    complaintId: 'CS-PNQ-2026-900102',
    title: 'Uncovered manhole cover missing on JM Road lane',
    description: 'Concrete manhole chamber is fully exposed near pedestrian crossing. Only one citizen has reported it so far, flagged urgently by safety override.',
    category: 'open_manhole',
    severity: 5,
    lng: 73.8415,
    lat: 18.5236,
    address: 'Jangli Maharaj Road, Near Balgandharva, Shivajinagar, Pune',
    landmark: 'JM Road Crossing',
    wardCode: 'W-SHI',
    status: 'under_review',
    supportCount: 1,
    createdDaysAgo: 0.15,
    images: ['/samples/open-manhole.jpg'],
    nearbyCount90d: 1,
    storyTag: 'jm_road_manhole',
    creatorIdx: 2,
  });

  // Signature Verification Queue Item 1: Drainage (awaiting verification with matched before/after)
  const verifDrain = await buildIssue({
    complaintId: 'CS-PNQ-2026-900103',
    title: 'Choked storm drain cleared near Rajaram Bridge',
    description: 'Pre-monsoon silt accumulation clogged concrete drainage grate causing runoff backup toward residential lane.',
    category: 'drainage_blockage',
    severity: 4,
    lng: 73.8312,
    lat: 18.4789,
    address: 'Sinhagad Road, Near Rajaram Bridge, Pune',
    landmark: 'Rajaram Bridge Junction',
    wardCode: 'W-SIN',
    status: 'awaiting_verification',
    supportCount: 6,
    createdDaysAgo: 1.8,
    images: ['/samples/drainage-blocked-before.jpg'],
    nearbyCount90d: 3,
    assignedWorker: workerUsers[0],
    verificationStatus: 'submitted',
    creatorIdx: 4,
  });
  await RepairEvidence.create({
    issueId: verifDrain._id,
    workerId: workerUsers[0]._id,
    beforeImageUrl: '/samples/drainage-blocked-before.jpg',
    afterImages: [{
      url: '/samples/drainage-cleaned-after.jpg',
      caption: 'Cleared concrete grate & swept curb after desilting',
      uploadedAt: new Date(now - 3 * hourMs).toISOString(),
      isSample: true,
      metadataStripped: true,
    }],
    workNotes: 'Removed 4 sacks of compacted silt and plastic debris. Flushed inlet with jetting hose; flow verified clear.',
    materialsUsed: 'Jetting truck, safety cones, desilting spades',
    capturedLocation: { type: 'Point', coordinates: [73.8312, 18.4789] },
    aiAssessment: {
      assessment: 'repair_appears_visible',
      observations: [
        'Comparison assets show cleared concrete grate and unobstructed curb inflow.',
        'Field worker notes document silt removal and flushing.',
        'Human officer visual confirmation required before final resolution.',
      ],
      remainingVisibleDamage: [],
      imageClarityNote: 'Daylight comparison frames are sharp enough for manual inspection.',
      locationConsistencyNote: 'Black-and-yellow curb styling matches; verify landmarks manually.',
      requiresHumanApproval: true,
      provider: 'rule_based_fallback',
      disclaimer: 'Rule-based demonstration review. Only an authorized municipal officer may approve resolution.',
    },
    status: 'submitted',
    isDemo: true,
  });

  // Signature Verification Queue Item 2: Pothole (awaiting verification with matched before/after)
  const verifPothole = await buildIssue({
    complaintId: 'CS-PNQ-2026-900104',
    title: 'Deep arterial pothole on Baner Main Road',
    description: 'Two-lane road cavity near office park entrance creating skidding risk for morning commuters.',
    category: 'pothole',
    severity: 4,
    lng: 73.7885,
    lat: 18.5598,
    address: 'Baner Road, Near Balewadi High Street Turn, Pune',
    landmark: 'Baner IT Junction',
    wardCode: 'W-BAN',
    status: 'awaiting_verification',
    supportCount: 9,
    createdDaysAgo: 2.3,
    images: ['/samples/pothole-before.jpg'],
    nearbyCount90d: 2,
    assignedWorker: workerUsers[1],
    verificationStatus: 'submitted',
    creatorIdx: 6,
  });
  await RepairEvidence.create({
    issueId: verifPothole._id,
    workerId: workerUsers[1]._id,
    beforeImageUrl: '/samples/pothole-before.jpg',
    afterImages: [{
      url: '/samples/pothole-repaired-after.jpg',
      caption: 'Hot-mix asphalt patch compacted flush with carriageway',
      uploadedAt: new Date(now - 5 * hourMs).toISOString(),
      isSample: true,
      metadataStripped: true,
    }],
    workNotes: 'Cut loose edges, applied tack coat, filled cavity with compacted hot-mix tarmac. Opened lane after rolling.',
    materialsUsed: 'Hot-mix asphalt (80 kg), tack coat bitumen',
    capturedLocation: { type: 'Point', coordinates: [73.7885, 18.5598] },
    aiAssessment: {
      assessment: 'repair_appears_visible',
      observations: [
        'Smooth dark rectangular asphalt patch appears in after-repair photograph.',
        'Loose gravel around prior cavity edges is no longer visible.',
        'Officer should confirm patch compaction level and edge sealing.',
      ],
      remainingVisibleDamage: [],
      imageClarityNote: 'Good daylight clarity for manual review.',
      locationConsistencyNote: 'Confirm lane marking and curb alignment on slider.',
      requiresHumanApproval: true,
      provider: 'rule_based_fallback',
      disclaimer: 'Rule-based demonstration review. Only an authorized municipal officer may approve resolution.',
    },
    status: 'submitted',
    isDemo: true,
  });

  // Public Before/After Resolved Showcase Issues (2 crisp verified repairs)
  const resolvedDrain = await buildIssue({
    complaintId: 'CS-PNQ-2026-880201',
    title: 'Stormwater drain desilted on Law College Road',
    description: 'Blocked drain grate cleared ahead of evening showers, eliminating curb stagnation.',
    category: 'drainage_blockage',
    severity: 4,
    lng: 73.8298,
    lat: 18.5152,
    address: 'Law College Road, Kothrud-Deccan Border, Pune',
    landmark: 'Near FTII Lane',
    wardCode: 'W-KOT',
    status: 'closed',
    supportCount: 11,
    createdDaysAgo: 9,
    resolvedHoursLater: 16,
    images: ['/samples/drainage-blocked-before.jpg'],
    nearbyCount90d: 1,
    assignedWorker: workerUsers[0],
    verificationStatus: 'approved',
    storyTag: 'resolved_today_showcase',
    creatorIdx: 0,
  });
  const evRes1 = await RepairEvidence.create({
    issueId: resolvedDrain._id,
    workerId: workerUsers[0]._id,
    beforeImageUrl: '/samples/drainage-blocked-before.jpg',
    afterImages: [{
      url: '/samples/drainage-cleaned-after.jpg',
      caption: 'Drain grate cleared and washed',
      uploadedAt: new Date(now - 8 * dayMs).toISOString(),
      isSample: true,
      metadataStripped: true,
    }],
    workNotes: 'Full desilting completed and debris hauled to transfer station.',
    status: 'approved',
    isDemo: true,
  });
  await Verification.create({
    issueId: resolvedDrain._id,
    repairEvidenceId: evRes1._id,
    reviewerId: officerUsers[0]._id,
    decision: 'approved',
    notes: 'Clear outflow verified visually against before frame.',
  });
  await Feedback.create({
    issueId: resolvedDrain._id,
    userId: citizenUsers[0]._id,
    rating: 5,
    comment: 'Quick cleanup before the evening rain. Drain is flowing properly now.',
    confirmedResolved: true,
    isDemo: true,
  });

  const resolvedPothole = await buildIssue({
    complaintId: 'CS-PNQ-2026-880202',
    title: 'Severe carriageway pothole resurfaced in Koregaon Park',
    description: 'Deep asphalt crater patched and leveled near North Main Road crossing.',
    category: 'pothole',
    severity: 4,
    lng: 73.8965,
    lat: 18.5382,
    address: 'North Main Road, Lane 5, Koregaon Park, Pune',
    landmark: 'Lane 5 Junction',
    wardCode: 'W-KOR',
    status: 'resolved',
    supportCount: 8,
    createdDaysAgo: 6,
    resolvedHoursLater: 19,
    images: ['/samples/pothole-before.jpg'],
    nearbyCount90d: 1,
    assignedWorker: workerUsers[1],
    verificationStatus: 'approved',
    storyTag: 'resolved_today_showcase',
    creatorIdx: 1,
  });
  const evRes2 = await RepairEvidence.create({
    issueId: resolvedPothole._id,
    workerId: workerUsers[1]._id,
    beforeImageUrl: '/samples/pothole-before.jpg',
    afterImages: [{
      url: '/samples/pothole-repaired-after.jpg',
      caption: 'Fresh tarmac patch compacted flush',
      uploadedAt: new Date(now - 5 * dayMs).toISOString(),
      isSample: true,
      metadataStripped: true,
    }],
    workNotes: 'Resurfaced cavity and sealed perimeter with bitumen emulsion.',
    status: 'approved',
    isDemo: true,
  });
  await Verification.create({
    issueId: resolvedPothole._id,
    repairEvidenceId: evRes2._id,
    reviewerId: officerUsers[1]._id,
    decision: 'approved',
    notes: 'Surface leveling appears clean and properly sealed.',
  });
  await Feedback.create({
    issueId: resolvedPothole._id,
    userId: citizenUsers[1]._id,
    rating: 4,
    comment: 'Much smoother for two-wheelers now.',
    confirmedResolved: true,
    isDemo: true,
  });

  // Kothrud root-cause chain (water_leakage -> pothole -> road_damage)
  await buildIssue({
    complaintId: 'CS-PNQ-2026-900120',
    title: 'Continuous water main leakage along Karve Road edge',
    description: 'Slow pressurized seepage wetting asphalt base over past two weeks.',
    category: 'water_leakage',
    severity: 3,
    lng: 73.809,
    lat: 18.5082,
    address: 'Karve Road, Near Kothrud Stand, Pune',
    wardCode: 'W-KOT',
    status: 'in_progress',
    supportCount: 4,
    createdDaysAgo: 21,
    images: ['/samples/waterlogging.jpg'],
    nearbyCount90d: 2,
    assignedWorker: workerUsers[3],
  });
  await buildIssue({
    complaintId: 'CS-PNQ-2026-900121',
    title: 'Repeat pothole opening adjacent to Karve Road leak',
    description: 'Pavement previously patched 30 days ago reopened alongside persistent moisture.',
    category: 'pothole',
    severity: 4,
    lng: 73.8099,
    lat: 18.5087,
    address: 'Karve Road Eastbound, Kothrud, Pune',
    wardCode: 'W-KOT',
    status: 'assigned',
    supportCount: 7,
    createdDaysAgo: 10,
    images: ['/samples/pothole-before.jpg'],
    nearbyCount90d: 4,
    assignedWorker: workerUsers[1],
  });

  // Hadapsar root-cause chain (garbage -> drain -> waterlogging)
  await buildIssue({
    complaintId: 'CS-PNQ-2026-900130',
    title: 'Commercial waste pileup near Magarpatta drain line',
    description: 'Unsegregated packaging spilling into roadside stormwater channel.',
    category: 'garbage_overflow',
    severity: 3,
    lng: 73.9272,
    lat: 18.5056,
    address: 'Hadapsar-Magarpatta Connector, Pune',
    wardCode: 'W-HAD',
    status: 'reported',
    supportCount: 5,
    createdDaysAgo: 14,
    images: ['/samples/garbage-overflow.jpg'],
    nearbyCount90d: 3,
  });
  await buildIssue({
    complaintId: 'CS-PNQ-2026-900131',
    title: 'Choked stormwater culvert near Noble Hospital road',
    description: 'Blocked drain grate trapping rainwater along Hadapsar arterial corridor.',
    category: 'drainage_blockage',
    severity: 4,
    lng: 73.928,
    lat: 18.5051,
    address: 'Noble Hospital Approach Road, Hadapsar, Pune',
    wardCode: 'W-HAD',
    status: 'under_review',
    supportCount: 6,
    createdDaysAgo: 6,
    images: ['/samples/drainage-blocked-before.jpg'],
    nearbyCount90d: 3,
  });

  // Worker 0 active task list items so /worker/dashboard feels immediately rich
  await buildIssue({
    complaintId: 'CS-PNQ-2026-900140',
    title: 'Desilt clogged roadside chamber near Swargate depot',
    description: 'Heavy leaf litter restricting drain runoff near main bus exit.',
    category: 'drainage_blockage',
    severity: 3,
    lng: 73.8588,
    lat: 18.5015,
    address: 'Jedhe Chowk Service Road, Swargate, Pune',
    wardCode: 'W-SWA',
    status: 'assigned',
    supportCount: 4,
    createdDaysAgo: 1.1,
    images: ['/samples/drainage-blocked-before.jpg'],
    nearbyCount90d: 2,
    assignedWorker: workerUsers[0],
  });
  await buildIssue({
    complaintId: 'CS-PNQ-2026-900141',
    title: 'Emergency drainage pump check at Sinhagad Road subway',
    description: 'Minor standing water noted along side wall after overnight shower.',
    category: 'waterlogging',
    severity: 4,
    lng: 73.8282,
    lat: 18.4754,
    address: 'Sinhagad Road Underpass, Pune',
    wardCode: 'W-SIN',
    status: 'in_progress',
    supportCount: 8,
    createdDaysAgo: 0.7,
    images: ['/samples/waterlogging.jpg'],
    nearbyCount90d: 4,
    assignedWorker: workerUsers[0],
  });

  // ── 8. BULK HISTORICAL & ACTIVE DATASET (~180 more issues across 90 days) ───
  const categoriesPool: IssueCategory[] = [
    'pothole', 'pothole', 'pothole',
    'drainage_blockage', 'drainage_blockage', 'drainage_blockage',
    'waterlogging', 'waterlogging',
    'garbage_overflow', 'garbage_overflow',
    'road_damage', 'road_damage',
    'broken_streetlight', 'broken_streetlight',
    'water_leakage',
    'damaged_footpath',
    'fallen_tree',
  ];

  const statusesOlder: IssueStatus[] = ['resolved', 'resolved', 'closed', 'closed', 'resolved', 'rejected', 'assigned', 'in_progress'];
  const statusesRecent: IssueStatus[] = ['reported', 'under_review', 'assigned', 'in_progress', 'awaiting_verification', 'resolved', 'reopened'];

  // Active demo complaint owned by Priya Nair (citizen@civicsense.demo) so citizen home feels live
  await buildIssue({
    complaintId: 'CS-PNQ-2026-880203',
    title: 'Broken streetlight pole outside Kothrud Depot footpath',
    description: 'Streetlight housing unlit after rain showers; pedestrians have low visibility near evening bus exit.',
    category: 'broken_streetlight',
    severity: 3,
    lng: 73.8065,
    lat: 18.5068,
    address: 'Paud Road Footpath, Near Kothrud Depot, Pune',
    landmark: 'Kothrud Bus Depot',
    wardCode: 'W-KOT',
    status: 'in_progress',
    supportCount: 4,
    createdDaysAgo: 0.8,
    images: ['/samples/broken-streetlight.jpg'],
    nearbyCount90d: 1,
    assignedWorker: workerUsers[4],
    creatorIdx: 0,
  });

  // Bulk loop: keep rejected count zero for citizen index 0 so demo citizen home looks crisp
  const totalBulk = 177;
  for (let i = 0; i < totalBulk; i++) {
    // Bias slightly toward high-load wards (Katraj, Hadapsar, Sinhagad, Shivajinagar)
    const wardIdx = rand() < 0.45 ? pick([2, 5, 9, 1]) : Math.floor(rand() * wardDocs.length);
    const ward = PUNE_WARDS[wardIdx];
    const cat = pick(categoriesPool);
    const tpl = pick(ISSUE_TEMPLATES[cat]);
    const ageDays = Math.round((rand() * 88 + 0.5) * 10) / 10;
    const status = ageDays > 18 ? pick(statusesOlder) : pick(statusesRecent);
    const jitterLng = (rand() - 0.5) * 0.022;
    const jitterLat = (rand() - 0.5) * 0.02;
    const supportCount = Math.floor(rand() * 9) + 1;
    const nearbyCount90d =
      ward.code === 'W-KAT' || ward.code === 'W-SIN'
        ? Math.floor(rand() * 4) + 1
        : Math.floor(rand() * 3);

    const createdIssue = await buildIssue({
      complaintId: `CS-PNQ-2026-${String(700000 + i)}`,
      title: `${tpl.title} — ${ward.name}`,
      description: tpl.desc,
      category: cat,
      severity: cat === 'open_manhole' ? 5 : Math.min(5, Math.max(1, tpl.sev + (rand() > 0.72 ? 1 : rand() < 0.25 ? -1 : 0))),
      lng: Math.round((ward.lng + jitterLng) * 10000) / 10000,
      lat: Math.round((ward.lat + jitterLat) * 10000) / 10000,
      address: `Sector ${Math.floor(rand() * 9) + 1} Main Link Road, ${ward.name}, Pune`,
      landmark: `${ward.name} Bus Stop`,
      wardCode: ward.code,
      status,
      supportCount,
      createdDaysAgo: ageDays,
      resolvedHoursLater: Math.round(rand() * 44 + 4),
      images: SAMPLE_IMAGES[cat],
      nearbyCount90d,
    });

    if (['resolved', 'closed'].includes(status) && rand() < 0.55) {
      await Feedback.create({
        issueId: createdIssue._id,
        userId: citizenUsers[i % citizenUsers.length]._id,
        rating: Math.min(5, Math.max(2, Math.round(3.1 + rand() * 1.9))),
        comment: rand() > 0.4 ? 'Issue addressed satisfactorily by field crew.' : undefined,
        confirmedResolved: true,
        isDemo: true,
      }).catch(() => {});
    }
  }

  // ── 9. Preventive Tasks ─────────────────────────────────────────────────────
  await PreventiveTask.insertMany([
    {
      taskCode: 'PRV-2026-1001',
      title: 'Pre-monsoon desilting — Katraj Hospital drainage trunk',
      description: 'Inspect and clear 6 roadside storm grates along Bharati Hospital emergency corridor before monsoon onset.',
      category: 'drainage_blockage',
      wardId: wardByCode.get('W-KAT')?._id,
      departmentId: deptByCode.get('DRAIN')?._id,
      assignedWorkerId: workerUsers[0]._id,
      createdBy: officerUsers[0]._id,
      location: { type: 'Point', coordinates: [73.8586, 18.4581] },
      address: 'Bharati Hospital Road, Katraj, Pune',
      riskScore: 84,
      relatedIssueIds: [katrajDrain._id],
      sourceType: 'predictive_engine',
      status: 'scheduled',
      dueAt: new Date(now + 2 * dayMs),
      isDemo: true,
    },
    {
      taskCode: 'PRV-2026-1002',
      title: 'Joint leak & base inspection — Karve Road corridor',
      description: 'Water Supply + Roads combined check where recurring potholes cluster next to seepage reports.',
      category: 'water_leakage',
      wardId: wardByCode.get('W-KOT')?._id,
      departmentId: deptByCode.get('WATER')?._id,
      assignedWorkerId: workerUsers[3]._id,
      createdBy: officerUsers[0]._id,
      location: { type: 'Point', coordinates: [73.809, 18.5082] },
      address: 'Karve Road, Kothrud, Pune',
      riskScore: 72,
      sourceType: 'root_cause',
      status: 'completed',
      dueAt: new Date(now - 3 * dayMs),
      completedAt: new Date(now - 2 * dayMs),
      isDemo: true,
    },
    {
      taskCode: 'PRV-2026-1003',
      title: 'Sinhagad Road underpass drainage pump readiness check',
      description: 'Verify standby dewatering pump seals and intake screens.',
      category: 'waterlogging',
      wardId: wardByCode.get('W-SIN')?._id,
      departmentId: deptByCode.get('DRAIN')?._id,
      assignedWorkerId: workerUsers[0]._id,
      createdBy: officerUsers[4]._id,
      location: { type: 'Point', coordinates: [73.8282, 18.4754] },
      address: 'Sinhagad Road Underpass, Pune',
      riskScore: 79,
      sourceType: 'monsoon_sim',
      status: 'in_progress',
      dueAt: new Date(now + 1 * dayMs),
      isDemo: true,
    },
  ]);

  // ── 10. Seed Initial Notifications & Audit Logs ─────────────────────────────
  await Notification.insertMany([
    {
      recipientId: officerUsers[0]._id,
      type: 'critical_alert',
      title: 'Safety override: Open manhole on JM Road',
      message: 'CS-PNQ-2026-900102 flagged Critical for urgent human review despite having 1 report.',
      complaintId: 'CS-PNQ-2026-900102',
      link: '/officer/complaints',
      severity: 'critical',
    },
    {
      recipientId: officerUsers[0]._id,
      type: 'verification_submitted',
      title: '2 repairs awaiting officer verification',
      message: 'CS-PNQ-2026-900103 (Sinhagad Road) and CS-PNQ-2026-900104 (Baner) have completion photos ready.',
      link: '/officer/verification',
      severity: 'warning',
    },
    {
      recipientId: citizenUsers[0]._id,
      type: 'verification_decision',
      title: 'Issue resolved: Law College Road drain',
      message: 'CS-PNQ-2026-880201 repair evidence was approved. Thank you for rating the resolution.',
      complaintId: 'CS-PNQ-2026-880201',
      link: '/citizen/complaints',
      severity: 'success',
    },
  ]);

  await AuditLog.insertMany([
    {
      actorId: adminUser._id,
      actorEmail: adminUser.email,
      actorRole: 'admin',
      action: 'DEMO_DATASET_SEEDED',
      resourceType: 'system',
      details: { city: 'Pune', wards: wardDocs.length, departments: deptDocs.length, issuesSeeded: totalBulk + 13 },
    },
  ]);

  const finalCounts = {
    users: await User.countDocuments(),
    wards: await Ward.countDocuments(),
    departments: await Department.countDocuments(),
    issues: await Issue.countDocuments(),
    assets: await InfrastructureAsset.countDocuments(),
    preventiveTasks: await PreventiveTask.countDocuments(),
  };

  console.log('[seed] Pune demonstration dataset ready:', finalCounts);
  return finalCounts;
}
