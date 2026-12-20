import * as turf from '@turf/turf';
import {
  ACTIVE_ISSUE_STATUSES,
  DEFAULT_DUPLICATE_RADIUS_METERS,
  EMERGENCY_CORRIDOR_BUFFER_METERS,
  type IssueCategory,
} from '@civicsense/shared';
import { InfrastructureAsset, Issue, SystemSettings, Ward } from '../../models/index.js';

export function haversineMeters(
  lng1: number,
  lat1: number,
  lng2: number,
  lat2: number
): number {
  const from = turf.point([lng1, lat1]);
  const to = turf.point([lng2, lat2]);
  return Math.round(turf.distance(from, to, { units: 'meters' }));
}

export function tokenizeText(text: string): Set<string> {
  const stopWords = new Set([
    'the', 'and', 'for', 'near', 'with', 'from', 'that', 'this', 'has', 'have',
    'been', 'very', 'also', 'road', 'street', 'pune', 'area', 'issue', 'problem',
  ]);
  return new Set(
    text
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !stopWords.has(t))
  );
}

export function jaccardSimilarity(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let intersect = 0;
  for (const token of a) {
    if (b.has(token)) intersect += 1;
  }
  const union = a.size + b.size - intersect;
  return union === 0 ? 0 : intersect / union;
}

export async function findWardForLocation(lng: number, lat: number) {
  const pt = turf.point([lng, lat]);
  const wards = await Ward.find({}).lean();

  // First try polygon containment
  for (const ward of wards) {
    try {
      const poly = turf.polygon(ward.boundary.coordinates);
      if (turf.booleanPointInPolygon(pt, poly)) {
        return ward;
      }
    } catch {
      // fallback to centroid
    }
  }

  // Fallback to nearest ward centroid
  let nearest = wards[0] ?? null;
  let minDist = Infinity;
  for (const ward of wards) {
    const d = haversineMeters(lng, lat, ward.center.coordinates[0], ward.center.coordinates[1]);
    if (d < minDist) {
      minDist = d;
      nearest = ward;
    }
  }
  return nearest;
}

export async function findNearestEssentialService(lng: number, lat: number) {
  const assets = await InfrastructureAsset.find({
    type: { $in: ['hospital', 'fire_station', 'school', 'substation'] },
    location: { $exists: true },
  }).lean();

  let best: { assetId: string; name: string; type: string; distanceMeters: number } | null = null;

  for (const asset of assets) {
    if (!asset.location?.coordinates) continue;
    const dist = haversineMeters(
      lng,
      lat,
      asset.location.coordinates[0],
      asset.location.coordinates[1]
    );
    if (!best || dist < best.distanceMeters) {
      best = {
        assetId: String(asset._id),
        name: asset.name,
        type: asset.type,
        distanceMeters: dist,
      };
    }
  }

  return best;
}

export async function evaluateEmergencyCorridorProximity(
  lng: number,
  lat: number,
  bufferMeters = EMERGENCY_CORRIDOR_BUFFER_METERS
) {
  const corridors = await InfrastructureAsset.find({
    type: 'emergency_corridor',
    corridorLine: { $exists: true },
  }).lean();

  const pt = turf.point([lng, lat]);
  let best: {
    corridorId: string;
    corridorName: string;
    distanceMeters: number;
    isAffected: boolean;
    alternativeRouteNote?: string;
  } | null = null;

  for (const c of corridors) {
    if (!c.corridorLine?.coordinates || c.corridorLine.coordinates.length < 2) continue;
    try {
      const line = turf.lineString(c.corridorLine.coordinates);
      const distKm = turf.pointToLineDistance(pt, line, { units: 'kilometers' });
      const distM = Math.round(distKm * 1000);
      const buf = c.metadata?.emergencyBufferMeters ?? bufferMeters;
      if (!best || distM < best.distanceMeters) {
        best = {
          corridorId: String(c._id),
          corridorName: c.name,
          distanceMeters: distM,
          isAffected: distM <= buf,
          alternativeRouteNote: c.metadata?.alternativeRouteNote,
        };
      }
    } catch {
      // skip malformed corridor
    }
  }

  return best;
}

export async function countNearbyRecurringIssues(
  lng: number,
  lat: number,
  category: IssueCategory,
  excludeIssueId?: string,
  radiusMeters = 350,
  days = 90
) {
  const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  const relatedCategories: Record<string, IssueCategory[]> = {
    drainage_blockage: ['drainage_blockage', 'waterlogging', 'open_manhole'],
    waterlogging: ['drainage_blockage', 'waterlogging', 'road_damage'],
    pothole: ['pothole', 'road_damage', 'water_leakage'],
    road_damage: ['pothole', 'road_damage', 'water_leakage'],
    water_leakage: ['water_leakage', 'pothole', 'road_damage'],
    garbage_overflow: ['garbage_overflow', 'drainage_blockage'],
    open_manhole: ['open_manhole', 'drainage_blockage'],
    broken_streetlight: ['broken_streetlight'],
    damaged_footpath: ['damaged_footpath', 'road_damage'],
    fallen_tree: ['fallen_tree'],
    other: ['other'],
  };

  const query: Record<string, unknown> = {
    category: { $in: relatedCategories[category] ?? [category] },
    createdAt: { $gte: since },
    status: { $ne: 'duplicate' },
    location: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: [lng, lat] },
        $maxDistance: radiusMeters,
      },
    },
  };
  if (excludeIssueId) {
    query._id = { $ne: excludeIssueId };
  }

  const nearby = await Issue.find(query)
    .select('_id complaintId createdAt category status')
    .limit(12)
    .lean();

  return {
    count: nearby.length,
    relatedIssueIds: nearby.map((n) => n._id),
    lastSimilarDate: nearby[0]?.createdAt,
  };
}

/**
 * Geospatial duplicate detection:
 * Uses MongoDB 2dsphere $nearSphere query + strict category compatibility + text token overlap + recency.
 * Never suggests merging unrelated categories (e.g. pothole vs streetlight at same spot).
 */
export async function detectPotentialDuplicates(input: {
  lng: number;
  lat: number;
  category: IssueCategory;
  title?: string;
  description?: string;
  radiusMeters?: number;
}) {
  const settings = await SystemSettings.findOne({ key: 'global' }).lean();
  const radius = input.radiusMeters ?? settings?.duplicateRadiusMeters ?? DEFAULT_DUPLICATE_RADIUS_METERS;

  const candidates = await Issue.find({
    status: { $in: ACTIVE_ISSUE_STATUSES },
    location: {
      $nearSphere: {
        $geometry: { type: 'Point', coordinates: [input.lng, input.lat] },
        $maxDistance: Math.max(radius, 50),
      },
    },
  })
    .select(
      'complaintId title description category status location address wardName images uniqueSupportCount priorityScore priorityLevel createdAt'
    )
    .limit(10)
    .lean();

  const compatibleMap: Record<IssueCategory, IssueCategory[]> = {
    pothole: ['pothole', 'road_damage'],
    road_damage: ['road_damage', 'pothole'],
    drainage_blockage: ['drainage_blockage', 'waterlogging'],
    waterlogging: ['waterlogging', 'drainage_blockage'],
    garbage_overflow: ['garbage_overflow'],
    water_leakage: ['water_leakage'],
    broken_streetlight: ['broken_streetlight'],
    damaged_footpath: ['damaged_footpath'],
    fallen_tree: ['fallen_tree'],
    open_manhole: ['open_manhole'],
    other: ['other'],
  };

  const queryTokens = tokenizeText(`${input.title ?? ''} ${input.description ?? ''}`);
  const allowedCats = compatibleMap[input.category] ?? [input.category];

  const matches = candidates
    .filter((c) => allowedCats.includes(c.category as IssueCategory))
    .map((c) => {
      const dist = haversineMeters(
        input.lng,
        input.lat,
        c.location.coordinates[0],
        c.location.coordinates[1]
      );
      const exactCat = c.category === input.category;
      const candTokens = tokenizeText(`${c.title} ${c.description}`);
      const textSim = queryTokens.size > 0 ? jaccardSimilarity(queryTokens, candTokens) : 0.35;
      const ageDays = (Date.now() - new Date(c.createdAt).getTime()) / (1000 * 60 * 60 * 24);
      const recencyScore = Math.max(0.2, 1 - ageDays / 45);
      const proximityScore = Math.max(0, 1 - dist / Math.max(radius * 1.5, 75));

      const matchScore = Math.round(
        (exactCat ? 40 : 25) +
          proximityScore * 30 +
          textSim * 20 +
          recencyScore * 10
      );

      return {
        issueId: String(c._id),
        complaintId: c.complaintId,
        title: c.title,
        category: c.category,
        status: c.status,
        address: c.address,
        wardName: c.wardName,
        imageUrl: c.images?.[0]?.url,
        uniqueSupportCount: c.uniqueSupportCount,
        priorityScore: c.priorityScore,
        priorityLevel: c.priorityLevel,
        createdAt: c.createdAt,
        distanceMeters: dist,
        matchScore: Math.min(99, matchScore),
        matchReason: exactCat
          ? `Same category (${input.category.replace(/_/g, ' ')}) within ${dist}m.`
          : `Closely related category (${c.category.replace(/_/g, ' ')}) within ${dist}m.`,
      };
    })
    .filter((m) => m.distanceMeters <= Math.max(radius, 80) && m.matchScore >= 42)
    .sort((a, b) => b.matchScore - a.matchScore);

  return {
    radiusMeters: radius,
    checkedCount: candidates.length,
    matches,
  };
}

/**
 * Simple deterministic reverse geocode using seeded Pune ward centroids/names
 * or live Nominatim when GEOCODING_PROVIDER=nominatim.
 */
export async function reverseGeocode(lng: number, lat: number): Promise<{
  address: string;
  landmark: string;
  wardId?: string;
  wardName?: string;
  source: 'nominatim' | 'demo_local';
}> {
  const ward = await findWardForLocation(lng, lat);
  const nearestAsset = await findNearestEssentialService(lng, lat);

  if (process.env.GEOCODING_PROVIDER === 'nominatim') {
    try {
      const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`;
      const res = await fetch(url, {
        headers: { 'User-Agent': process.env.GEOCODING_USER_AGENT ?? 'CivicSenseDemo/1.0' },
        signal: AbortSignal.timeout(4000),
      });
      if (res.ok) {
        const json = (await res.json()) as { display_name?: string; name?: string };
        if (json.display_name) {
          return {
            address: json.display_name.slice(0, 220),
            landmark: nearestAsset && nearestAsset.distanceMeters < 500 ? `Near ${nearestAsset.name}` : json.name ?? ward?.name ?? 'Pune',
            wardId: ward ? String(ward._id) : undefined,
            wardName: ward?.name,
            source: 'nominatim',
          };
        }
      }
    } catch {
      // Fallback below
    }
  }

  const landmark =
    nearestAsset && nearestAsset.distanceMeters <= 800
      ? `Near ${nearestAsset.name} (~${nearestAsset.distanceMeters}m)`
      : `${ward?.name ?? 'Central Pune'} Main Road`;

  return {
    address: `${landmark}, ${ward?.name ?? 'Pune'}, Maharashtra`,
    landmark,
    wardId: ward ? String(ward._id) : undefined,
    wardName: ward?.name,
    source: 'demo_local',
  };
}
