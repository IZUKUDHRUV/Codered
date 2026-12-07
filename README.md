# SkillPath — Code Red 2026 (Unisys PS-08)

Adaptive AI-Powered Training Plan Generator that turns scattered, duplicated legacy engineering material into a personalized, time-constrained learning trail.

## Local Run (<= 5 Commands)

```bash
npm install --prefix server
npm install --prefix client
npm run build --prefix client
npm start
```

Open `http://localhost:3001`. (Optional: set `GEMINI_API_KEY` in your shell to use live Gemini Flash + embeddings; otherwise mock AI runs automatically.)

### Seeded Accounts (`Payment Processing System`)
- **Admin**: `Admin1` / `admin1234`
- **Trainer**: `trainer@skillpath.dev` / `trainer123`
- **Learner 1 (3wk + 3h/wk)**: `alex@skillpath.dev` / `learner123`
- **Learner 2 (1wk + 2h/wk)**: `priya@skillpath.dev` / `learner123`

## Render Deploy (Single Web Service)
1. Push this repo to GitHub and create a **Blueprint** or **Web Service** in Render using `render.yaml`.
2. Set `GEMINI_API_KEY` (optional; mock fallback works without it) and keep `JWT_SECRET` auto-generated.
3. Build command: `npm run build` · Start command: `npm start` · Health check: `/api/health`.
4. If using Render's free tier, remove the `disk:` section in `render.yaml` (`seedIfEmpty` restores the demo corpus automatically).

## How R1–R7 Are Met
- **R1 Ingest** (`server/services/ingest.js`): Dedicated extractors for PDF (`pdf-parse`), DOCX (`mammoth`), PPTX (`officeparser`), OneNote HTML/PDF/DOCX exports, video/audio (Gemini transcription or `.srt`/`.vtt`), and sample code, tracking per-file status.
- **R2 Dedupe** (`server/services/dedupe.js`): Chunks and embeds text; cosine `>0.92` marks older chunk as duplicate (keeping newest), `0.80–0.92` flags overlap, and reports `% removed` + top overlapping files.
- **R3 Concepts** (`server/services/concepts.js`): Extracts strict JSON `{concepts:[...]}`, retries once on invalid JSON, merges duplicate concepts, and breaks prerequisite cycles via DFS.
- **R4 Estimate** (`server/services/estimate.js`): Pure JS formula `(words / 200 / 60) * difficulty(1.0 | 1.3 | 1.6) + 0.5h * exercises + video_min / 60`.
- **R5 Constraints** (`server/routes/learner.js`): Configurable `initial_weeks`, `hours_per_day`, `on_job_hours_week`, and optional `target_date`.
- **R6 Scheduler** (`server/services/scheduler.js`): Pure JS topological sort prioritizing `category weight (4/3/2/1) + dependents`, filling initial phase first, scheduling remaining topics into weekly on-the-job blocks, marking overflow as `deferred`, and outputting coverage %.
- **R7 Assess & SM-2** (`server/services/srs.js`): 5-MCQ concept check-ins with SM-2 intervals (`1, 3, 7, 14d`). `<60%` schedules 1d review and pushes dependents back; `>85%` marks mastered and pulls next concept forward, saving versioned plans with `change_summary`.
- **Differentiators**:
  - **Knowledge Drift & Contradiction Radar** (`server/services/conflicts.js`, `/trainer/drift-radar`): Detects cross-era contradictions (protocol drift, numeric/TTL mismatches, rule contradictions) across legacy documents and pins resolved **Legacy Trap Warnings** directly onto affected milestones on the Learner Trail.
  - **Day-1 Incident Readiness Simulator** (`/learner/simulator`): Interactive production outage triage drills grounded in system invariants and legacy traps.

## 2-Minute Demo Script
1. **Upload & Dedupe**: Sign in as `trainer@skillpath.dev` → open **Upload** to drop a new doc or code sample → open **Dedup Report** to inspect `% removed` and top overlapping files.
2. **Concept Map**: Open **Concept Map** to inspect the color-coded ReactFlow prerequisite DAG and R4 duration formulas.
3. **Compare Two Learners**: Sign in as `alex@skillpath.dev` (3wk+3h/wk → 100% coverage) vs `priya@skillpath.dev` (1wk+2h/wk → deferred legacy module).
4. **Fail Quiz & Adapt**: On Alex's trail, open a 5-MCQ check-in, submit wrong answers (`<60%`), return to **My Trail** to see `"Your path shifted a little"` and the 1-day SM-2 review due.
5. **Theme & Seasons**: Toggle Sun/Moon in the navbar and click `‹ December · Winter trail ›` to preview India seasonal headers in Day/Night modes.
