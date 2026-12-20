# Three-Minute Hackathon Demonstration Script

This walkthrough connects **all 4 user roles**, **real MongoDB persistence**, **Socket.IO updates**, **geospatial duplicate detection**, **dynamic scoring**, **Monsoon Simulation**, **Root-Cause Intelligence**, **human-gated repair verification**, and **Public Transparency**.

### 0:00 – 0:25 | Public Landing & Transparency
- Open `/` — show editorial map-first Pune hero, live MongoDB KPIs, and drag the **Before & After verified repair slider**.
- Click **"Explore Hackathon Demo"** (or go to `/login`).

### 0:25 – 0:55 | Citizen: Smart Report + Duplicate Detection
- Launch **Citizen** demo role → click **Report an Issue**.
- Step 1: Select **"Blocked Hospital Drain (Demo Story 1)"** sample photograph (automatically runs AI/fallback classification with honest uncertainty note).
- Step 2: Location is pre-pinned on **Bharati Vidyapeeth Hospital Road, Katraj** beside Bharati Hospital & Katraj Emergency Corridor.
- Step 3: **Geospatial Duplicate Detection** finds existing complaint **`CS-PNQ-2026-900101`** within meters. Click **Support existing issue** — unique support rises `2 → 3` and dynamic priority recalculates live!

### 0:55 – 1:45 | Municipal Officer: Command Center, Monsoon Mode & Root Cause
- Open **Officer** role (in second tab or switch demo account) → **`/officer/command-center`**.
- Select **`CS-PNQ-2026-900101`** — inspect **"Why this priority?"** panel showing factor breakdown.
- Also highlight **`CS-PNQ-2026-900102`** (**JM Road Open Manhole**) — **only 1 report**, yet flagged **Critical** via automatic **Safety Override**!
- Toggle **Heavy Rainfall Simulation** in the top toolbar — watch **`CS-PNQ-2026-900101`** cross **Critical (80+)**, monsoon zones light up, and the **Katraj Hospital – Swargate Emergency Corridor** highlight red (isolated simulation; DB untouched!).
- Briefly open **Hotspots & Root Cause** (`/officer/hotspots`) showing the linked `garbage_overflow → drainage_blockage → waterlogging` chain in Katraj.
- Back in Command Center drawer, assign **`CS-PNQ-2026-900101`** to **Sandeep Jadhav (Field Worker)**.

### 1:45 – 2:15 | Field Worker Mobile Flow
- Launch **Field Worker** role → open assigned Katraj drainage task.
- Tap **Start Work** → add work notes → click **Use Demo After Photo** (or upload photo) → **Submit Completed Work for Verification**.

### 2:15 – 2:45 | Human-Gated Repair Verification & Copilot
- Switch to **Officer** → **`/officer/verification`**.
- Drag the **Before & After comparison slider** on the submitted drainage repair, review the **AI-assisted / fallback observations**, and click **Approve & Mark Resolved**.
- Open **AI Copilot** (`/officer/copilot`) and click *"Which drainage issues may worsen during rainfall?"* to show grounded answers, inline Recharts chart, clickable complaint IDs, and explicit confirmation gate.

### 2:45 – 3:00 | Citizen Notification & Public Accountability
- Return to `/transparency` to show updated live metrics and before/after verified repairs.
- Mention `/admin/settings` where scoring weights, SLA targets, city defaults, and Demo Reset live.
