# Feature Implementation Status & Honest Limitations

| Capability | Status | Engine / Notes |
| --- | --- | --- |
| MERN monorepo (`shared`, `server`, `client`), 19 Mongoose models & indexes | Fully implemented | Genuine MongoDB (`MONGODB_URI` or ephemeral `mongodb-memory-server` fallback for local zero-config dev/test) |
| HTTP-only cookie auth, CSRF double-submit, `bcryptjs`, RBAC, citizen-only registration | Fully implemented | Backend-enforced across every protected route |
| Isolated Hackathon Demo Mode (4 roles, 1-click access, reset endpoint) | Fully implemented | Auto-disabled when `NODE_ENV=production` unless `ALLOW_DEMO_LOGIN=true` |
| Smart 3-step reporting, image magic-byte check, pure-JS EXIF/metadata stripping, draft autosave, idempotency | Fully implemented | Local disk or Cloudinary storage provider |
| Multimodal AI image triage & repair verification comparison | AI-assisted + Rule-based fallback | Uses Google Gemini when `GEMINI_API_KEY` is configured; cleanly falls back to labeled rule-based output when omitted |
| Dynamic Public Impact Priority Engine (0–100) + Safety Overrides + Override Audit Log | Fully implemented (deterministic) | Diminishing-returns report volume; factor breakdown + `PriorityHistory` |
| Geospatial Duplicate Detection (`$nearSphere` + category + text + recency) | Fully implemented | Never merges incompatible categories |
| Complaint Lifecycle State Machine + prototype SLA timers | Fully implemented | Enforced server-side; SLA durations are explicitly labelled prototype targets |
| Officer Command Center (Leaflet, Supercluster, Canvas Heatmap, Wards, Assets, Corridors, Drawer, List fallback) | Fully implemented | OpenStreetMap/CARTO tiles with offline failure notice |
| Predictive Infrastructure Failure Engine | Rule-based (v1) | Behind pluggable `PredictiveRiskEngine` interface; explicitly NOT a statistically validated failure probability |
| Root-Cause Intelligence Chains | Rule-based (spatial + temporal) | Phrased conservatively as possible contributing factors requiring inspection |
| Monsoon Intelligence Mode | Simulated + optional live weather | `open-meteo` supported when configured; scenario simulator is fully isolated from live DB records |
| Emergency Route Protection | Simulated corridors (Turf.js) | Distance calculations are real; corridors & bypass notes are labelled simulated demo assets |
| CivicSense AI Copilot | AI-assisted + Deterministic analytics | Controlled server-side MongoDB queries; confirmation gate before any task creation |
| Public Transparency Dashboard & Complaint Tracker | Fully implemented | PII stripped; public map coordinates generalized to ~200m |
| Multilingual i18next (`en`, `hi`, `mr`) | Fully implemented (core flows) | Covers navigation, landing hero, reporting wizard, and citizen dashboard |
| Voice Reporting | Browser-dependent | Uses Web Speech API where supported; transcription remains editable |
| Printable PDF / CSV Reports | Fully implemented | CSV formula-injection protected; PDF via print stylesheet |
| PWA Shell & Offline Drafts | Implemented (shell + drafts) | Service worker caches static shell only — never serves stale `/api/` responses as live |
| Email Notifications (SMTP) | Dependent on external config | Uses Nodemailer when `SMTP_*` env vars are provided; Socket.IO notifications work locally |

## Known Limitations & Future Improvements
- Official Pune PMC ward GeoJSON polygons and verified census population counts should replace the rectangular demonstration ward boundaries in production.
- Predictive risk scores (v1) should be trained/calibrated against multi-year historical work-order datasets before operational deployment.
- Live emergency routing (OSRM/Google Directions) can be plugged in behind the corridor proximity service.
- Automated Playwright visual regression suite requires installing Chromium browsers in CI; backend unit + end-to-end API workflow tests execute locally via Vitest + Supertest + `mongodb-memory-server`.
