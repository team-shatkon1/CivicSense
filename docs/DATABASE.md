# CivicSense Database Architecture (MongoDB + Mongoose)

All geospatial fields store GeoJSON `Point`, `LineString`, or `Polygon` coordinates in **`[longitude, latitude]`** order with `2dsphere` indexes.

## Collections (19 Mongoose Models)

1. **`users`** — Role (`citizen` | `officer` | `worker` | `admin`), `passwordHash` (`select: false`), `wardId`, `departmentId`, `isDemo`, `demoSlot`, `preferredLanguage`.
2. **`departments`** — `code` (unique), `name`, `shortName`, `headOfficerId`, `color`.
3. **`wards`** — `code` (unique), `center` (`2dsphere`), `boundary` (`Polygon`, `2dsphere`), `populationEstimate`, `drainageVulnerability`, `monsoonRiskLevel`.
4. **`issues`** — Canonical civic complaint: `complaintId` (unique), `trackingToken` (unique), `idempotencyKey` (sparse unique), `location` (`2dsphere`), `publicLocation` (`2dsphere`, generalized ~200m), `priorityScore`, `priorityLevel`, `priorityBreakdown`, `uniqueSupportCount`, `status`, `departmentId`, `assignedWorkerId`, `slaDeadline`, `slaBreached`, `recurrenceInformation`, `nearestEssentialService`, `emergencyCorridorImpact`, `verificationStatus`. Indexed on `location`, `status+priorityScore`, `wardId+category+createdAt`, `departmentId+status`, text index.
5. **`citizenreports`** — Individual citizen submissions linked to canonical `Issue` (supports duplicate links & additional evidence).
6. **`supports`** — Unique compound index `{ issueId: 1, userId: 1 }` preventing duplicate vote inflation.
7. **`complaintactivities`** — Immutable chronological audit timeline for status changes, assignments, notes, and overrides.
8. **`assignments`** — Department/worker dispatch records with status and due dates.
9. **`notifications`** — Per-user real-time notifications pushed over Socket.IO.
10. **`repairevidences`** — Worker after-repair photos, work notes, materials, GPS location, and AI/fallback observations.
11. **`verifications`** — Officer human review decisions (`approved` | `rejected` | `needs_more_evidence`) linked to `RepairEvidence`.
12. **`feedbacks`** — Unique `{ issueId: 1, userId: 1 }` post-resolution star ratings and comments.
13. **`infrastructureassets`** — Hospitals, schools, fire stations, drainage trunks, monsoon zones (`Point`, `2dsphere`), and emergency corridors (`LineString`, `2dsphere`).
14. **`riskassessments`** — Cached explainable rule-based infrastructure failure risk snapshots.
15. **`weathersnapshots`** — Weather snapshots for `normal`, `light`, `heavy`, and `extreme` scenarios.
16. **`priorityhistories`** — Audit log of every score change (`previousScore`, `newScore`, `triggerType`, `reason`, snapshot).
17. **`preventivetasks`** — Actionable maintenance tasks generated from predictions, root-cause chains, monsoon simulations, or Copilot confirmation.
18. **`auditlogs`** — Security & governance events (registrations, role updates, manual priority overrides, verification decisions, demo resets).
19. **`systemsettings`** — Global configurable city settings, scoring weights, SLA hours, safety overrides, duplicate radius.
