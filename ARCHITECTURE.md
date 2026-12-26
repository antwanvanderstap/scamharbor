# ScamHarbor — Architecture & Service Overview

## System Summary

ScamHarbor is a community scam-awareness platform. Visitors can check suspicious messages for scam signals, submit reports to a shared database, and opt in to sharing anonymised threat intelligence with the wider security community via a MISP-compatible feed.

The stack is intentionally minimal: a static front end hosted on Netlify, backed entirely by Supabase (database, auth, file storage, and serverless functions). There is no custom application server.

---

## Component Map

```
┌─────────────────────────────────────────────────────────────────────┐
│  GitHub (source of truth)                                           │
│  └─ auto-deploy on push to main                                     │
└──────────────────────┬──────────────────────────────────────────────┘
                       │
                       ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Netlify  (static hosting)                                          │
│  ├─ index.html      — quick check box, latest reports, founder      │
│  ├─ check.html / check.js — message checker and report form         │
│  ├─ manifest.webmanifest / pwa.js / sw.js — install + Android Share │
│  ├─ reports.html    — all approved reports (app.js, also on index)  │
│  ├─ guides.html, patterns/ — the nine scam guides                   │
│  ├─ scene-player.js — plays the illustrated scenes in guides        │
│  ├─ help.html       — "I've been scammed" steps (US)                │
│  ├─ about.html, privacy.html                                        │
│  ├─ iocs.html / iocs.js — public list of approved indicators        │
│  ├─ admin.html / .js / .css — admin page                            │
│  └─ styles.css, fonts/ (self-hosted)                                │
└──────────────────────┬──────────────────────────────────────────────┘
                       │  Supabase JS SDK (browser)
                       ▼
┌─────────────────────────────────────────────────────────────────────┐
│  Supabase                                                           │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │  PostgreSQL database                                        │   │
│  │  ├─ categories     — report taxonomy (seed data)            │   │
│  │  ├─ profiles       — user profile (created on signup)       │   │
│  │  ├─ reports        — community submissions                  │   │
│  │  ├─ report_media   — screenshot metadata (unused)           │   │
│  │  ├─ attributes     — extracted IOCs per report              │   │
│  │  └─ signals        — scam signal tags per report            │   │
│  │                                                             │   │
│  │  RLS policies on all tables                                 │   │
│  │  submit_report() RPC  — SECURITY DEFINER insert             │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │  Auth                                                       │   │
│  │  └─ Magic-link email (⚠ SMTP not yet configured)            │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │  Storage                                                    │   │
│  │  └─ screenshots bucket  (private, unused, no policies)      │   │
│  └─────────────────────────────────────────────────────────────┘   │
│                                                                     │
│  ┌─────────────────────────────────────────────────────────────┐   │
│  │  Edge Functions  (Deno / TypeScript)                        │   │
│  │  ├─ enrich-iocs       — URLhaus proxy for IOC lookups       │   │
│  │  ├─ analyse-message   — Claude Haiku 5.5 second opinion     │   │
│  │  ├─ submit-report     — bot check, then stores a report     │   │
│  │  ├─ misp-feed         — MISP-compatible JSON threat feed    │   │
│  │  └─ ioc-feed          — indicator feed (JSON / CSV / text)  │   │
│  └─────────────────────────────────────────────────────────────┘   │
└────────────┬─────────────────────────────┬──────────────────────────┘
             │                             │
             ▼                             ▼
┌────────────────────┐       ┌─────────────────────────────┐
│  URLhaus           │       │  MISP consumers             │
│  abuse.ch free API │       │  (other instances polling   │
│  URL + host lookup │       │   /functions/v1/misp-feed)  │
└────────────────────┘       └─────────────────────────────┘
```

---

## Data Flows

### 1 — Message check (no submission)

```
Browser
  └─ User selects message type, fills sender + message fields
  └─ check.js runs pattern matching locally (no network call)
  └─ Result rendered: risk level + matched signals
  └─ extractIOCs() pulls URLs / IPs / emails / domains from text
  └─ enrichIOCs() → POST /functions/v1/enrich-iocs
       └─ Edge Function → URLhaus API (url + host endpoints)
       └─ Results rendered async in result card
```

### 2 — Community report submission

```
Browser
  └─ User fills check form and clicks "Submit report"
  └─ POST /functions/v1/submit-report  { Turnstile token, report }
       └─ Edge Function → Cloudflare siteverify (bad token → HTTP 403)
       └─ submit_report_checked() → submit_report()  (service role only)
            ├─ Rate limit: 5 an hour per visitor, 200 a day in total
            │    (over the limit → HTTP 429, code PT429)
            ├─ INSERT INTO reports
            ├─ INSERT INTO signals  (one row per matched signal)
            └─ Returns new report id
  └─ INSERT INTO attributes (indicators; trigger allows 60 per report,
       within 10 minutes of submission)
  └─ Success message shown; report awaits moderator review
```

### 3 — Moderation (planned)

```
Moderator logs in via magic link
  └─ Dashboard queries reports WHERE confidence = 'pending'
  └─ Moderator approves → confidence = 'moderator_confirmed'
  └─ Approved reports become visible in community feed
  └─ Reports with share_misp = true become eligible for MISP export
```

### 4 — Indicator list and feed

```
iocs.html (browser)                       External tool (or curl)
  └─ reads attributes via anon key          └─ GET /functions/v1/ioc-feed
                                                 ?format=json|csv|txt
                                                 &type=url,domain,ip,email,phone
Both show only indicators whose report has
  confidence = 'moderator_confirmed' AND share_community = true
Values are validated, de-duplicated across reports, and returned with
severity, scam type, report count and first/last reported dates.
ioc-feed must be deployed with --no-verify-jwt to be publicly fetchable.
```

### 5 — MISP feed export

```
External MISP instance (or curl)
  └─ GET /functions/v1/misp-feed
       └─ Edge Function queries reports
            WHERE confidence = 'moderator_confirmed'
            AND share_misp = true
       └─ Transforms to MISP Event + Attributes + Tags JSON
       └─ Returns array of MISP-compatible events
            (Cache-Control: max-age=300)
```

---

## Security Model

| Layer | Mechanism |
|---|---|
| Database access | Row Level Security (RLS) on all tables |
| Anonymous read | Only `confidence = moderator_confirmed` rows are publicly readable |
| Anonymous write | Reports and signals only via the `submit-report` Edge Function; there are no INSERT policies on `reports`, `signals` or `report_media`, so the rate limit and the review step can't be skipped. Indicators can be added to a new, unreviewed report |
| Bot check | The report form shows Cloudflare Turnstile. The `submit-report` Edge Function verifies the token, then calls `submit_report_checked()` with the service role. Visitors can't call `submit_report()` themselves (migration 013) |
| Rate limiting | Visitors are counted by a salted hash of their IP address (`private.visitor_hash()`), never the address itself. Limits are set at the top of `submit_report()` in migration 011 |
| Moderator access | Authenticated role with additional RLS policies (mod_read_all, mod_update) |
| API key | Supabase anon key is public by design — safe because RLS enforces all access rules |
| Consent | Submitting a report means agreeing to publication, so the form always sends `share_community = true`. `share_misp` is an optional checkbox; the MISP feed only includes opt-in rows |
| PDF / screenshot reading | Text is extracted in the browser (pdf.js for PDFs, Tesseract.js OCR for screenshots and scanned pages). Files are never uploaded, only their text if a report is submitted |

---

## External Dependencies

| Service | Purpose | Cost | Notes |
|---|---|---|---|
| GitHub | Source control, CI trigger | Free | Connects to Netlify auto-deploy |
| Netlify | Static hosting, CDN | Free tier | Publish dir: `.` (repo root) |
| Supabase | DB, Auth, Storage, Edge Functions | Free tier | Project ref: `fahdvfrhwgyymmzhrmay` |
| URLhaus (abuse.ch) | IOC enrichment — URL/host threat lookup | Free, no key | Rate-limited; capped at 10 items per call |
| Netlify Functions + Blobs | Visit counter on public pages, not admin | Free tier | `count.js` → `netlify/functions/count.mjs` adds to daily totals; `visits.mjs` shows them on the admin page. No IPs, identifiers or single visits stored. New public pages must be added to `PAGES` in `count.mjs` |
| jsDelivr CDN | Supabase JS UMD bundle | Free | `@supabase/supabase-js@2/dist/umd/supabase.js` |
| jsDelivr CDN | pdf.js and Tesseract.js, loaded by `check.js` only when a PDF or screenshot is dropped | Free | Pinned: `pdfjs-dist@6.5.438`, `tesseract.js@7.0.0` (its OCR engine and English language data also come from jsDelivr) |
| SMTP provider | Magic-link auth emails | ⚠ Not configured | Requires Resend.com or IONOS SMTP in Supabase Auth settings |

---

## Outstanding Gaps

| # | Gap | Impact | Resolution |
|---|---|---|---|
| 1 | SMTP not configured | Magic-link login unavailable; moderation blocked | Add Resend.com or IONOS SMTP in Supabase → Auth → Email Settings |
| 2 | Moderation UI not built | Submitted reports remain in pending state indefinitely | Build moderator dashboard (requires auth first) |
| 4 | `enrich-iocs` edge function not deployed | IOC enrichment silently fails | Run: `npx supabase functions deploy enrich-iocs --project-ref fahdvfrhwgyymmzhrmay` |
| 5 | `analyse-message` edge function not deployed | AI second opinion unavailable; rules-only result shown | Hardened and ready — follow AI_SETUP.md (secret, migration 007, deploy) |
