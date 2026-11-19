# MentorAmp — SAM Frontend Handoff: Implementation & Verification Report

Date: 2026-11-19 · Scope: `mentoramp.zip` (React/Vite frontend) + `mentor-amp-backend(2).zip` (FastAPI backend) against `SAM_YUNG_FRONTEND_HANDOFF_COMPLETE(1).md`

## 1. What the handoff asked for

The handoff document lists backend APIs that exist and are verified working but were **not wired into the frontend**, organised as §2A–§2E and a step-by-step plan §4.1–§4.7, plus two display conventions that must be honoured everywhere (§3):

- **CONV-02** — synthetic/illustrative data must never present as production-approved (badges + banners).
- **CONV-05** — continuity status must come from independently recomputed arithmetic; the stored flag is shown only when it diverges; forged/stored-true-against-recomputed-false must raise a critical alert.

Task areas: Assumptions Engine (§2A/§4.1), Valuation Detail & Rollforward (§2B/§4.2), M5 governance objects — rollforward templates/jobs, governance reports, derived datasets (§2C/§4.6), model-variable & published-output edits + live dashboard stats (§2D/§4.4), admin registries — asset positions, variable catalog, input records, import-session log, project archive (§2E/§4.5/§4.7).

## 2. What was implemented

### Shared layer
- `src/types/mentoramp-api.ts` — full TypeScript contract types for every newly wired endpoint (assumption tables/curves/behavior, valuation detail, rollforward attribution, M5 governance entities, asset positions, variable catalog, records browsers, import-session log, archive, run cancel/retry).
- `src/components/ui/GovernanceBadges.tsx` (+ css) — reusable `GovernanceClassificationBadge` and `GovernanceNoticeBanner` (CONV-02) and `ContinuityStatusBanner` (CONV-05), used by every surface below.

### Assumptions Engine (new `src/pages/input-library/AssumptionsEngine.jsx`, mounted in `InputWorkflowScreens.jsx`)
Powers both the **Assumption Tables** and **Factor Tables** tabs. Covers all 12 §2A endpoints: registry table list with project-vs-global scoping, CONV-02 classification column + a working *Production approved only* filter, detail with dimensions/sample preview/fingerprint/approval metadata, live lookup playground with interpolation & boundary overrides, pin-for-projection handoff, the five calculators (mortality project, monthly decrement, yield curves + discount factor, baseline lapse with the CONV-04 zero-is-valid rule enforced client-side, dynamic lapse), and a paged/searchable **records browser** over `/v1/inputs/assumptions|factors/{id}/records`.

### Valuation & Rollforward (`src/components/valuation/ValuationPanels.jsx`)
Mounted as a new **"Valuation & Rollforward"** tab in Results Explorer and a collapsible **"Run governance"** section in the Trace/Investigation workspace. Shows subordinate valuation records with the documented §2B projection-run fallback, and the rollforward attribution schedule with **CONV-05**: recomputed arithmetic is authoritative, tolerance/max-difference summary, stored-vs-recomputed divergence exposed, critical banner on `is_tampered_or_forged`.

### M5 Governance studio (new `src/pages/governance/RollforwardGovernance.jsx`, tab in Reports)
Four entity workspaces — rollforward templates, jobs, governance reports, derived datasets — each with list/detail, draft create/edit, publish, new-version branching, archive, job status/run-set update, and CONV-05/CONV-02 banners throughout.

### Admin & registries
- `AdminSettings.tsx` — two new sections (Asset positions, Variable catalog), a live workspace-stats panel from `/v1/dashboard/stats`, and the project **archive** form (reason captured, confirm, `projects:write` gated, refetch).
- New `AssetPositionsPanel.tsx` — full CRUD with pagination against `/v1/asset-positions/`.
- New `VariableCatalogPanel.tsx` — global `/v1/variables/` catalog with kind filter, detail, and admin-only create/update/delete (works around the documented backend quirks, see §4).
- `DataManager.tsx` — collapsible **import-session log** timeline (`/v1/import-sessions/{id}/log`) inside an active session, deriving level/actor/message from the real event shape.

### Model & dashboard
- `ModelWorkspace.jsx` — per-variable **PATCH/DELETE** inline editing and a new **Published outputs** card with PATCH/DELETE, gated by the backend's real mutability rule (validated/draft editable; approved/published locked) with the "edits reset validation to draft" notice.
- `dashboard.jsx` — live KPI substitution from `/v1/dashboard/stats?project_id=…` (runs, statuses, products, inforce/policy counts, currency totals, asset as-of date) plus relative-dated recent runs, all with silent fallback.

Already-wired items re-verified, untouched: run cancel/retry, dataset approve/reject with the four-eyes error path, model lifecycle buttons, project dashboard.

## 3. Build & runtime verification

- `npm run build` (tsc -b + Vite): **passes with zero errors** (1,981 modules).
- Backend run locally in the sandbox (SQLite schema from models, `seed_demo` + `seed_indexed` + `demo_run` playbook from §1 of the handoff): every previously-unwired endpoint returns 200 and real payloads.
- **Live browser verification** against the running pair (both exposed via forwarded URLs): sign-in as `demo-admin@mentoramp.local`; dashboard switched across all 4 projects with live SPIA stats ($5.5M reserve, 2 success runs); assumption lookup returned 0.00145 STEP_FLOOR with fingerprint verified and CONV-02 notice; records browser paged 222 rows; rollforward showed the honest CONV-05 zero-state (backend genuinely returns `count:0` for the demo runs); **full governance lifecycle exercised through the UI** — created a template draft, published it (edit action correctly disappeared), branched a v2 draft, and saw `rollforward_template.created/published/version_created` land in Admin → Recent activity audit; variable catalog rendered 163 live entries; model workspace variable edit form populated from the live record and cancelled cleanly; Investigate showed the embedded valuation/rollforward panels; Factor Tables variant behaved per-kind.

## 4. Backend issues found during wiring (candidate fixes)

None block the frontend (all worked around), but these are genuine backend defects worth queuing:

1. `GET /v1/variables/?product=…` → **500** — `product_applicability.any(product)` evaluated over a JSON column (Postgres JSONB operator on SQLite).
2. `POST /v1/variables/` **requires `id`** in the body although the registry regenerates it; re-registering a soft-deleted name → 500 on the unique index (soft delete should exclude archived rows or upsert revive).
3. `PUT /v1/variables/{name}` silently ignores `label`/`kind` and stores bare `default_value` scalars as null (must be `{value: x}`); the route doc vs storage columns mismatch is confusing.
4. `demo_run.py` requires `AUTH_MODE=disabled` (no credential flags) — document or add flags.
5. Seed scripts write SQLite relative to CWD; a relative `DATABASE_URL` silently creates a second empty DB when run from the repo root — default to an absolute path or resolve against the backend dir.
6. Import-session log events lack `level`/`message`/`actor` fields the API sketch implied; either enrich the payload or update the contract doc.

## 5. Live demo state left behind (SQLite smoke DB)

The browser verification created: one governance template "Q4 2026 SPIA cohort rollforward" (v1 published, v2 draft) and two smoke rollforward jobs from the build agents. These are auditable artifacts in the local demo DB only; the shipped repos are unaffected (only `backend/.env` was added, for local smoke testing).

## 6. Reproduce locally

Frontend: `npm ci && npm run dev` (API base via `VITE_API_BASE_URL`, default `http://localhost:8001/`).
Backend: create venv, `pip install -r requirements.txt`, set `APP_ENV=local` + SQLite `DATABASE_URL` (absolute path), create schema from models, run `seed_demo.py`, `seed_indexed.py`, then `AUTH_MODE=disabled` + `demo_run.py`, restart with JWT, log in as the demo admin.
Note: the sandbox has `APP_ENV=PROD` globally — always override it when testing locally.
