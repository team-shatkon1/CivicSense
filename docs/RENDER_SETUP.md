# Step-by-Step Deployment Guide: Everything on Render + MongoDB Atlas

CivicSense is configured as a **single full-stack Render Web Service**: one Node process serves the built React frontend (`client/dist`), the Express REST API (`/api/v1`), uploaded photos (`/uploads`), and Socket.IO (`/socket.io`) on **one single HTTPS origin**.

Benefits:
- **Zero CORS or cross-domain cookie issues** (`COOKIE_SAME_SITE=lax` works on Safari, iOS, and Incognito).
- **One URL, one Render service, one uptime ping.**
- Fits completely inside Render Free Tier's **750 free instance-hours/month**.

---

## Step 1: Create Free MongoDB Atlas Cluster (M0)
1. Sign up at https://www.mongodb.com/atlas.
2. Click **Build a Database** → choose **M0 Free** → region **Mumbai (`ap-south-1`)**.
3. Create a database user (e.g. `civicsense_admin`) and save the password.
4. Go to **Network Access** → **Add IP Address** → **Allow Access From Anywhere (`0.0.0.0/0`)**.
5. Click **Connect** → **Drivers (Node.js)** and copy your URI:
   ```
   mongodb+srv://civicsense_admin:<PASSWORD>@cluster0.xxxxx.mongodb.net/civicsense?retryWrites=true&w=majority
   ```

---

## Step 2: (Optional) Set Up Cloudinary for Persistent Image Uploads
On Render Free Tier, local disk uploads reset whenever the service restarts. Cloudinary keeps new citizen and worker photos permanently.
1. Create a free account at https://cloudinary.com.
2. Copy **Cloud Name**, **API Key**, and **API Secret**.
*(Even without Cloudinary, the app runs without crashing and all 8 built-in sample demo photos in `client/public/samples/` always load.)*

---

## Step 3: Push Code to GitHub
Confirm `.env` is ignored by `.gitignore` (never commit secrets), then push:
```bash
git init
git add .
git commit -m "CivicSense full-stack Render deployment"
git remote add origin https://github.com/<your-username>/civicsense.git
git push -u origin main
```

---

## Step 4: Deploy Everything on Render (Single Web Service)

### Option A — Blueprint (`render.yaml`, Fastest)
1. Open https://dashboard.render.com → **New +** → **Blueprint**.
2. Connect your GitHub repo. Render automatically detects [`render.yaml`](../render.yaml).
3. Enter your secrets when prompted:
   - **`MONGODB_URI`** *(required)*: your Atlas connection string
   - **`GEMINI_API_KEY`** *(optional)*: leave blank to use deterministic rule-based AI fallbacks
   - **`CLOUDINARY_CLOUD_NAME` / `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET`** *(optional)*: leave blank to use temporary local disk storage
   - `JWT_SECRET` and `CSRF_SECRET` are **auto-generated** by Render!
   - `RENDER_EXTERNAL_URL` is **auto-injected** by Render and automatically picked up for CORS, CSRF origin checks, Socket.IO CORS, and self-ping keep-alive.
4. Click **Apply**.

### Option B — Manual Web Service
1. Render Dashboard → **New +** → **Web Service** → choose your GitHub repo.
2. Service settings:
   - **Runtime:** Node
   - **Region:** Singapore
   - **Build Command:** `npm install --include=dev && npm run build`
   - **Start Command:** `npm run start -w server`
   - **Health Check Path:** `/api/v1/ping`
   - **Plan:** Free
3. Add these Environment Variables:
   ```env
   NODE_ENV=production
   SERVE_CLIENT=true
   USE_IN_MEMORY_MONGO=false
   MONGODB_URI=<your-mongodb-atlas-uri>
   JWT_SECRET=<random-64-char-hex-string>
   CSRF_SECRET=<random-64-char-hex-string>
   COOKIE_SECURE=true
   COOKIE_SAME_SITE=lax
   DEMO_MODE=true
   ALLOW_DEMO_LOGIN=true
   KEEP_ALIVE_ENABLED=true
   KEEP_ALIVE_INTERVAL_MIN=12
   STORAGE_PROVIDER=cloudinary
   WEATHER_PROVIDER=open-meteo
   GEOCODING_PROVIDER=nominatim
   GEMINI_MODEL=gemini-2.0-flash
   VITE_DEMO_MODE=true
   VITE_MAP_TILE_URL=https://tile.openstreetmap.org/{z}/{x}/{y}.png
   ```
   *(Optionally add `GEMINI_API_KEY`, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`.)*

---

## Step 5: Verify Deployment & Auto-Seed
When the first deploy boots with `DEMO_MODE=true` and `ALLOW_DEMO_LOGIN=true`, the server automatically seeds the realistic Pune dataset (`196` issues, `10` wards, `6` departments, demo users) into your empty MongoDB Atlas database.

Check these URLs on your Render domain (e.g. `https://civicsense.onrender.com`):
- `/` → React landing page loads with map & stats
- `/officer/command-center` → Direct refresh works (SPA fallback served by Express)
- `/api/v1/ping` → `{"ok":true,"service":"civicsense-api","ts":...}`
- `/api/v1/health` → shows `database.mode: "external"`

To manually reset the demo database later from your machine:
```bash
MONGODB_URI="<your-atlas-uri>" FORCE_EXTERNAL_MONGO=true npm run seed:reset
```

---

## Step 6: Keep Render Free Tier Awake (Two-Layer Ping Setup)
1. **Built-in self-ping ([`server/src/utils/keepAlive.ts`](../server/src/utils/keepAlive.ts))**
   - Runs automatically on Render using `RENDER_EXTERNAL_URL`.
   - Pings `GET /api/v1/ping` every `12` minutes (no DB load).
   - **Honest Render caveat:** If Render spins down the container after 15 minutes of *external* idle time, the internal Node timer stops too. Always pair it with the free external monitor below.
2. **External Free Uptime Monitor (Required for 24/7 warm state)**
   - Sign up free at **UptimeRobot** (https://uptimerobot.com) or **cron-job.org** (https://cron-job.org).
   - Create an **HTTP(s) monitor**:
     - **URL:** `https://<your-service>.onrender.com/api/v1/ping`
     - **Method:** `GET`
     - **Interval:** Every **10 minutes** (UptimeRobot allows 5 min; cron-job.org allows 1–14 min)
     - **Expected Status:** `200 OK`

---

## Security Checklist Before Sharing Publicly
- [ ] Set `ALLOW_DEMO_LOGIN=false` and `DEMO_MODE=false` if moving past hackathon judging.
- [ ] Never add secrets (`MONGODB_URI`, `JWT_SECRET`, `GEMINI_API_KEY`, `CLOUDINARY_API_SECRET`) with a `VITE_` prefix.
- [ ] Confirm `/api/v1/health` reports `database.mode: "external"`.
