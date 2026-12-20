# CivicSense

**Tagline:** See the problem. Predict the risk. Fix the city.  
**Category:** Smart Civic Infrastructure Monitoring and Predictive Management (MERN Stack)  
**Primary Demonstration City:** Pune, Maharashtra, India (configurable via `SystemSettings`)

CivicSense transforms reactive municipal complaint management into proactive, transparent, and data-driven infrastructure operations across four role-based portals: **Citizens**, **Municipal Officers**, **Field Workers**, and **City Administrators**.

> **Demonstration Data Notice:** All seeded Pune localities, approximate population figures, emergency corridors, weather scenarios, and SLA targets (Critical 6h, High 24h, Medium 72h, Low 7d) are fictional demonstration records for prototype evaluation only — not official municipal commitments or census figures.

---

## Key Innovations

1. **Dynamic Public Impact Priority Engine (0–100):** Deterministic, explainable formula weighing Severity (30%), Unique Citizen Reports with diminishing returns (20%), Population Impact (15%), Essential Service Proximity (15%), Weather Exposure (10%), and Historical Recurrence (10%), with automatic **Safety Overrides** so single-report open manholes or electrical hazards flag Critical for urgent human review.
2. **Geospatial Duplicate Detection:** MongoDB `2dsphere` `$nearSphere` matching within a configurable 50m radius + category compatibility + text token overlap so unrelated issues (e.g., pothole vs streetlight) are never merged.
3. **Monsoon Intelligence Mode:** Isolated simulation (`Normal`, `Light`, `Heavy`, `Extreme` rainfall) recalculating priorities, risk indices, and emergency corridors without mutating live operational records unless an officer explicitly creates a preventive task.
4. **Root-Cause & Predictive Risk Engine:** Explainable spatial/temporal chains (e.g., garbage → drain blockage → waterlogging; water leakage → pothole) phrased conservatively as *possible contributing factors* requiring field inspection.
5. **AI-Assisted Repair Verification:** Before-and-after interactive slider with Gemini Vision or honest rule-based fallback. Only an authorized human officer can approve final resolution.
6. **CivicSense AI Copilot:** Controlled server-side analytical tools (never LLM-generated raw DB queries) returning verified stats, inline charts, complaint links, honest source tags, and confirmation gates before any mutating action.

---

## Architecture (Monorepo)

```text
civicsense/
  shared/        # Types, constants, deterministic priority engine, Zod schemas
  server/        # Node.js + Express + TypeScript + Mongoose + Socket.IO + Turf.js + Gemini
  client/        # React 18 + Vite + TypeScript + Tailwind + Leaflet + Supercluster + Recharts + i18next
  docs/          # API, Database, Deployment, 3-Minute Demo Script, Feature Status
  .env.example
```

---

## Quick Start (Local Development)

### Prerequisites
- Node.js `>= 20` and npm `>= 10`
- MongoDB Atlas URI or local `mongod` (**optional for dev/demo**: when `USE_IN_MEMORY_MONGO=true` and no external MongoDB is reachable, the server automatically starts a genuine ephemeral MongoDB instance via `mongodb-memory-server` with full `2dsphere` indexes and aggregation pipelines)

### Install & Build
```bash
cp .env.example .env
npm install
npm run build:shared
```

### Seed Demonstration Data (Optional — auto-seeds on empty DB in demo mode)
```bash
npm run seed          # Seeds Pune dataset if empty
npm run seed:reset    # Resets and rebuilds full Pune dataset
```

### Run Development Servers
```bash
npm run dev           # Starts Express API (:5000) and Vite React client (:5173)
```

- Frontend: `http://localhost:5173`
- Backend API: `http://localhost:5000/api/v1/health`

### Test, Typecheck & Production Build
```bash
npm run typecheck
npm test
npm run build
```

---

## Demo Accounts (Isolated Demo Mode)

Demo login is enabled in development (`DEMO_MODE=true`) and **automatically disabled in production** unless `ALLOW_DEMO_LOGIN=true` is explicitly set. Use the one-click role cards on `/login`, or sign in with password `CivicSense!2026`:

| Role | Email | Portal |
| --- | --- | --- |
| Citizen | `citizen@civicsense.demo` | `/citizen/dashboard` |
| Municipal Officer | `officer@civicsense.demo` | `/officer/command-center` |
| Field Worker | `worker@civicsense.demo` | `/worker/dashboard` |
| City Administrator | `admin@civicsense.demo` | `/admin/dashboard` |

---

## Documentation

- [API Documentation](docs/API.md)
- [Database Architecture](docs/DATABASE.md)
- [Deployment Guide (Vercel + Render + Atlas + Cloudinary)](docs/DEPLOYMENT.md)
- [Three-Minute Hackathon Demo Script](docs/DEMO_SCRIPT.md)
- [Feature Implementation Status & Honest Limitations](docs/FEATURE_STATUS.md)
