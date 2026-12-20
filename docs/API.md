# CivicSense REST API Reference (`/api/v1`)

All responses use the consistent envelope:
```json
{ "success": true, "data": {}, "meta": {} }
```
Errors return:
```json
{ "success": false, "error": { "code": "CODE", "message": "Human readable message" } }
```

Authentication uses HTTP-only cookie `civicsense_session` + double-submit CSRF cookie/header `civicsense_csrf` / `X-CSRF-Token`.

## Health & Meta
- `GET /health` — API, database mode, and configured provider status
- `GET /wards` — All Pune demo wards with computed Ward Health Scores
- `GET /departments` — Municipal departments with live issue/worker counts
- `GET /assets` — Hospitals, schools, fire stations, emergency corridors, monsoon zones
- `GET /geocode/reverse?lat=&lng=` — Nominatim (when configured) or local Pune fallback
- `GET /global-search?q=` — Auth-protected search for `Ctrl/Cmd + K`

## Auth (`/auth`)
- `POST /auth/register` — Public citizen registration ONLY (`role` forced server-side to `citizen`)
- `POST /auth/login` — Email/password sign-in
- `GET /auth/demo-accounts` — Lists seeded demo accounts if `DEMO_MODE` enabled
- `POST /auth/demo-login` — Isolated 1-click demo login (disabled in production unless explicitly enabled)
- `POST /auth/logout` — Clears session cookies
- `GET /auth/me` — Current session user
- `PATCH /auth/profile` — Update name, locality, phone, preferred language

## Uploads & Image Analysis (`/uploads`)
- `POST /uploads/images` — Auth required; multipart up to 5 images (`JPEG/PNG/WebP`); magic byte verification + pure-JS EXIF/metadata stripping; local or Cloudinary storage
- `POST /uploads/analyze-image` — Gemini multimodal analysis returning structured JSON, with honest rule-based fallback when `GEMINI_API_KEY` is omitted

## Issues (`/issues`)
- `GET /issues` — Filters (`wardId`, `category`, `priorityLevel`, `status`, `departmentId`, `assignedWorkerId`, `overdue`, `recurring`, `search`, `mine`, `assignedToMe`), pagination, sorting (`priority`, `newest`, `oldest`, `support`, `sla`). Public/non-staff responses strip PII and generalize GPS coordinates (~200m).
- `GET /issues/track/:identifier` — Public lookup by `complaintId` or `trackingToken`
- `GET /issues/nearby?lng=&lat=&radius=` — MongoDB `2dsphere` `$nearSphere` query
- `POST /issues/duplicates` — Category-compatible geospatial duplicate check (default 50m radius)
- `POST /issues` — Auth required; idempotency-safe submission, auto-ward & dept routing, initial priority calculation, SLA deadline, officer notifications
- `GET /issues/:id` — Details, timeline, priority history, evidence, feedback
- `POST /issues/:id/support` — Unique support per citizen (`409` on duplicate vote), atomic recount, priority recalculation, Socket.IO broadcast
- `PATCH /issues/:id/status` — Strict backend state machine enforcement (`worker` restricted to assigned tasks and `in_progress`/`awaiting_verification`; only `officer`/`admin` can resolve)
- `POST /issues/:id/assign` — Officer/admin assigns department & worker
- `POST /issues/:id/bulk-assign` — Bulk dispatch (officer/admin)
- `POST /issues/:id/priority` — Officer/admin manual priority override with mandatory reason + `AuditLog`
- `GET /issues/:id/history` — Chronological activity & priority history
- `POST /issues/:id/evidence` — Worker submits completion photos & notes -> `awaiting_verification` + AI/fallback comparison
- `POST /issues/:id/verify` — Officer/admin approves, rejects, or requests more evidence (human-only resolution gate)
- `POST /issues/:id/reopen` — Reporter or officer reopens unresolved issue
- `POST /issues/:id/feedback` — Citizen rating (1–5) & comment post-resolution
- `POST /issues/:id/merge` / `POST /issues/:id/unmerge` — Officer duplicate management
- `GET /issues/export/csv` — CSV export with formula-injection neutralization (officer/admin)

## Intelligence, Weather & Verification
- `GET /analytics/overview` — Live MongoDB aggregations (summary, trends, categories, departments, ward health, before/after showcases)
- `GET /hotspots` — Recurring incidents, root-cause chains, emergency corridor impacts
- `GET /predictions?scenario=` — Explainable 0–100 risk index (officer/admin)
- `GET /preventive-tasks` / `POST /preventive-tasks` — Manage preventive maintenance tasks
- `GET /weather` — Open-Meteo (if configured) or simulated weather snapshot
- `POST /monsoon/simulate` — Isolated rainfall simulation (`normal`/`light`/`heavy`/`extreme`)
- `GET /verification/queue` — Officer repair verification queue
- `POST /copilot` — Controlled server-side AI Copilot analytics query (officer/admin)
- `GET /reports/summary` — Executive briefing JSON for printable PDF report

## Admin (`/admin`, `admin` role required)
- `GET /admin/settings` / `PATCH /admin/settings` — City config, scoring weights, SLA targets, safety overrides, duplicate radius
- `GET /admin/users` / `PATCH /admin/users/:id` — Staff & citizen management
- `GET /admin/audit-logs` — Immutable security & override logs
- `POST /admin/departments` / `PATCH /admin/wards/:id`
- `POST /admin/demo/reset` — Rebuilds Pune demo dataset (strictly gated by `DEMO_MODE`)
