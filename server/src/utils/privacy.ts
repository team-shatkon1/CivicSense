import type { IIssue } from '../models/Issue.js';

/**
 * Generalizes coordinates to ~220m precision for public unauthenticated endpoints
 * so residential addresses are never pinpointed precisely while preserving ward-level GIS utility.
 */
export function generalizeCoords(lng: number, lat: number): [number, number] {
  const step = 0.002; // ~200m
  return [
    Math.round(lng / step) * step,
    Math.round(lat / step) * step,
  ];
}

export function sanitizeIssueForPublic(issue: Record<string, unknown> | IIssue) {
  const raw = typeof (issue as IIssue).toObject === 'function' ? (issue as IIssue).toObject() : issue;
  return {
    _id: raw._id,
    complaintId: raw.complaintId,
    title: raw.title,
    description: raw.description,
    category: raw.category,
    location: raw.publicLocation ?? raw.location,
    generalizedLocation: true,
    address: raw.landmark ? `Near ${raw.landmark}, ${raw.wardName ?? 'Pune'}` : `${raw.wardName ?? 'Pune'} locality`,
    wardId: raw.wardId,
    wardName: raw.wardName,
    images: (raw.images ?? []).map((img: Record<string, unknown>) => ({
      url: img.url,
      caption: img.caption,
      uploadedAt: img.uploadedAt,
      isSample: img.isSample,
    })),
    severity: raw.severity,
    priorityScore: raw.priorityScore,
    priorityLevel: raw.priorityLevel,
    priorityBreakdown: raw.priorityBreakdown,
    uniqueSupportCount: raw.uniqueSupportCount,
    status: raw.status,
    departmentId: raw.departmentId,
    verificationStatus: raw.verificationStatus,
    slaDeadline: raw.slaDeadline,
    slaBreached: raw.slaBreached,
    reopenedCount: raw.reopenedCount,
    emergencyCorridorImpact: raw.emergencyCorridorImpact,
    nearestEssentialService: raw.nearestEssentialService
      ? {
          name: raw.nearestEssentialService.name,
          type: raw.nearestEssentialService.type,
          distanceMeters: raw.nearestEssentialService.distanceMeters,
        }
      : undefined,
    recurrenceInformation: raw.recurrenceInformation
      ? {
          nearbyCount90d: raw.recurrenceInformation.nearbyCount90d,
          isRecurring: raw.recurrenceInformation.isRecurring,
        }
      : undefined,
    isDemo: raw.isDemo,
    dataSource: raw.dataSource,
    createdAt: raw.createdAt,
    updatedAt: raw.updatedAt,
    resolvedAt: raw.resolvedAt,
  };
}

export function sanitizeUser(user: object) {
  const u = user as Record<string, unknown>;
  return {
    _id: u._id,
    name: u.name,
    email: u.email,
    role: u.role,
    phone: u.phone,
    locality: u.locality,
    wardId: u.wardId,
    departmentId: u.departmentId,
    preferredLanguage: u.preferredLanguage ?? 'en',
    isDemo: Boolean(u.isDemo),
    isActive: u.isActive !== false,
    lastLoginAt: u.lastLoginAt,
    createdAt: u.createdAt,
  };
}
