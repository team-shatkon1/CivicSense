# Deployment Guide — CivicSense

## Target Topology
- **Frontend:** Vercel (`client/` built to `dist/`)
- **Backend:** Render or Railway (`shared/` + `server/`)
- **Database:** MongoDB Atlas (M0+ with `2dsphere` geospatial indexes)
- **Image Storage:** Cloudinary (`STORAGE_PROVIDER=cloudinary`)

## 1. MongoDB Atlas
1. Create a cluster and database user.
2. Allow Render/Railway egress IPs in Network Access.
3. Copy connection string into `MONGODB_URI`.

## 2. Backend (Render / Railway)
- Root directory: repository root (npm workspaces)
- Build command: `npm install && npm run build:shared && npm run build:server`
- Start command: `npm run start -w server`
- Required environment variables:
  - `NODE_ENV=production`
  - `MONGODB_URI=<Atlas URI>`
  - `USE_IN_MEMORY_MONGO=false`
  - `JWT_SECRET=<random 64-char secret>`
  - `CSRF_SECRET=<random 64-char secret>`
  - `COOKIE_SECURE=true`
  - `COOKIE_SAME_SITE=none` (when frontend and backend are on different domains)
  - `CLIENT_URL=https://your-app.vercel.app`
  - `CORS_ORIGINS=https://your-app.vercel.app`
  - `STORAGE_PROVIDER=cloudinary` + `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`
  - Optional: `GEMINI_API_KEY`, `WEATHER_PROVIDER=open-meteo`, `GEOCODING_PROVIDER=nominatim`, `SMTP_*`
  - Demo safety: leave `ALLOW_DEMO_LOGIN=false` in production (set `true` only for dedicated hackathon judging deployments).

## 3. Frontend (Vercel)
- Framework: Vite
- Build command: `npm run build -w shared && npm run build -w client`
- Output directory: `client/dist`
- Public env vars:
  - `VITE_API_URL=https://your-api.onrender.com/api/v1`
  - `VITE_SOCKET_URL=https://your-api.onrender.com`
  - `VITE_DEMO_MODE=false` (or `true` for judging deployment)
- Add SPA rewrite in Vercel so React Router deep links resolve to `/index.html`.
