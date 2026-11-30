# BuildMind master completion checklist

Updated: 2026-11-28  
Frontend starting HEAD: `5a1ed22daa085dc165c9336e5e4cfae58fd96fb4`  
Backend audited HEAD: `25309cd82417fb1e821a09f4e9fbc6084dfc0b2f` (`feature/fasttrack-final-backend`)

Status vocabulary: `NOT STARTED`, `IN PROGRESS`, `UI IMPLEMENTED`, `CONTRACT VERIFIED`,
`LIVE INTEGRATED`, `VERIFIED COMPLETE`, `BLOCKED`, `NOT SUPPORTED BY CURRENT BACKEND`.

| Module | Discovery | UI | Contract | Live integration | Tests/evidence | Status / next action |
| --- | --- | --- | --- | --- | --- | --- |
| Public homepage | complete | accepted | n/a | n/a | 222 unit baseline; responsive evidence | VERIFIED COMPLETE — protected checkpoint |
| Runtime configuration | complete | n/a | base URL and transport documented | API live at loopback through ignored same-origin proxy; committed `config.json` remains environment-neutral | live browser evidence | VERIFIED COMPLETE for local development |
| Authentication/session | complete | screens aligned to contract | 7 auth/session endpoints verified in contract | live registration/login and guarded routing passed | 245 tests include single-flight concurrent refresh and no-loop handling | LIVE INTEGRATED |
| Password recovery | complete | screens aligned to email + token contract | forgot/reset contracts verified | API and Mailpit live; UI round trip not yet run | screen fixture tests | UI IMPLEMENTED — complete disposable Mailpit reset round trip |
| Profile/security | complete | profile, password, sessions and security-event screens implemented | profile, password, status, sessions, revocation and events verified | profile/session inventory and revocation live browser verified | live screenshot and session-state defect correction | LIVE INTEGRATED except password-change round trip |
| Customer shell/dashboard | complete | guarded shell and project-backed dashboard implemented | notifications verified | disposable account dashboard live browser verified | screenshot + route/auth tests | LIVE INTEGRATED |
| Projects | complete | searchable list, create, detail, conflict-safe edit and lifecycle screens implemented | list/create/detail/update/lifecycle verified | create/list/update/search/lifecycle live browser passed | API fixtures and screenshots | LIVE INTEGRATED |
| Survey upload/extraction | complete | authenticated preview, extraction evidence, immutable review, and completed-with-zero-evidence recovery to manual boundary entry implemented | list, upload, status, private file, extraction and review verified | upload live verified; successful OCR review still needs extractable evidence | API/component regression and prior browser evidence | UI IMPLEMENTED — zero-evidence OCR is handled truthfully |
| Land workspace | complete | first-time coordinate entry, revision-aware correction, boundary drawing, point inspection, edge measurements, validation and confirmation implemented | replace, validation, confirmation and edges verified | first revision live verified with 20×30 m disposable polygon | API/live fixture; full regression | LIVE INTEGRATED for manual local-metric initialization; frontage role editing remains future work |
| Requirements | complete | catalogue-driven first-time creation, bounded rooms/floors, additional spaces, design method and conflict-safe revisions implemented | owner-scoped catalogue, snapshot and full revision write verified | catalogue and initial PUT previously live API verified; browser journey pending | API/schema/component regression; 260-test checkpoint | CONTRACT VERIFIED — browser retest remains |
| Regulation evidence | complete | project-scoped truthful unavailable boundary with professional-review guidance implemented | retrieve contract verified; approved corpus state not configured | deliberately not invoked without an approved corpus | backend negative evidence exists | BLOCKED for live evidence — no citations or legal conclusions fabricated |
| Generation/layouts | complete | actionable prerequisites, idempotent generation, actual candidate rendering, diagnostics and selection implemented | create/get/alternatives/select verified | disposable desktop and mobile browser journeys passed | API/component tests plus live browser evidence | LIVE INTEGRATED |
| Plan editor/revisions | complete | persisted plan inspection, supported edits, history, revert, warning acknowledgement and exact confirmation implemented | plan GET, candidates/apply/reject, versions/confirm/revert verified | room resize preview/apply and selection-to-confirmation passed at desktop/tablet/mobile | component regression plus live evidence | LIVE INTEGRATED for supported resize and confirmation paths |
| Instruction refinement | complete | instruction entry, server proposal provenance, validated candidate apply/reject and no-auto-apply boundary implemented in plan workspace | rule-based/LLM proposal contract verified | `RULE_BASED_LOCAL` proposal and apply passed at desktop/tablet/mobile | live browser/API assertions | LIVE INTEGRATED for supported rule-based resize instructions |
| Architect collaboration | complete | customer directory and existing consented request tracking implemented | directory and request list verified; creation blocked by missing policy-discovery contract | live workflow pending ready report/policy version | full regression | UI IMPLEMENTED PARTIAL — no policy version is guessed |
| Architect portal | complete | guarded shell, verified-profile dashboard, consent-scoped request queue, exact report download, response, feedback and completion implemented | dashboard/request/report/respond/feedback/complete verified | live role workflow pending an admin-provisioned architect | fixture-backed dashboard/queue/record 403 and load-failure regressions | UI IMPLEMENTED — server remains the authorization authority; privileged identity gated |
| Staff portal | complete | authenticated module-aware dashboard, assigned-task transitions and proposal withdrawal implemented | dashboard/tasks/proposals verified; monitoring and policy reads remain | live role workflow pending provisioned staff identity | fixture-backed 403/load failure regression | UI IMPLEMENTED PARTIAL — policy/monitoring views are contract-supported but not surfaced; privileged identity gated |
| Admin portal | complete | authenticated shell, dashboard, account activation/suspension, task inventory, monitoring and audit-chain verification implemented | dashboard/accounts/tasks/monitoring/audit verified | live role workflow pending provisioned admin identity | fixture-backed 403/load failure regression | UI IMPLEMENTED PARTIAL — catalogue, architect and staff administration remain contract/UI gaps; privileged identity gated |
| Reports/revisions | complete | exact confirmation, immediate preliminary-report creation, inventory and authenticated PDF download implemented | report create/list/status/download verified | real ready PDF created and downloaded in disposable desktop/mobile journeys | browser screenshots and PDF assertions | LIVE INTEGRATED |
| Global states/accessibility | complete | shared primitives and corrected public semantics/contrast | RFC 7807/error codes verified | n/a | 0 raw colours across 209 files; 56/56 contrast; 32/32 applicable Playwright checks across four widths | VERIFIED COMPLETE for tested routes |
| Final handover | complete | n/a | reconciled matrix and route inventory | disposable generation-to-PDF plus prior customer integrations verified | 264/264 tests; production/mock builds; evidence report | VERIFIED COMPLETE with evidence-based limitations |

## Runtime evidence

- `http://localhost:5182/health`: HTTP 200 on 2026-11-28.
- `http://localhost:5182/health/ready`: HTTP 200, MySQL/Python healthy and RAG degraded as expected without an approved corpus.
- Swagger at port 5182: HTTP 200.
- Mailpit at port 8027: HTTP 200.
- Frontend `http://127.0.0.1:4300/`: HTTP 200.
- Portable startup registered 148 routes and completed without warnings on 2026-11-28.
- Live customer Playwright suite passed 2/2 sequentially with disposable local data.
- Live planning mutation-to-PDF journey passed independently at 1280×800, 768×1024 and 360×780; portable shutdown was confirmed with no matching running containers.

## Exact resume point

2026-11-29 final frontend checkpoint: requirements creation and the supported land → requirements → generation → selection → editor handoff → confirmation → preliminary PDF path are implemented and live verified at desktop and mobile widths. Remaining work is backend/identity/data-policy gated as documented in `FINAL-HANDOVER.md`. Do not commit an operator-specific origin.

## Frontend completion slices (branch feature/frontend-completion)

Contract source: BuildMind-Platform `develop` at cd99aef, not this repository's `src/`.

| Slice | Status | Endpoints | Tests and verify | Evidence |
| --- | --- | --- | --- | --- |
| 2. Auth logic | complete | `GET /users/me/access`, `POST /users/me/password` (VERIFIED against develop) | `npm run verify` passed: 43 test files, 314 tests (was 39 and 270), lint, 0 raw colours across 220 files, 56/56 contrast, production and mock builds; axe 12/12 on the auth routes including change-password (mock build) | Mock journeys: customer, admin, staff and architect each land on their own area; in-app navigation to a forbidden area goes to /forbidden; a temporary-password account is forced to change its password, then signs in to /staff; screenshots at 390 and 1440 |
| 3. Admin shell, accounts and staff | complete | `GET /admin/modules`, `/dashboard`, `/customers`, `/accounts`, `/accounts/{id}`; `POST /accounts/{id}/suspend`, `/activate`, `/roles`, `/invitation`; `GET/POST /admin/staff`; `PUT /staff/{id}/modules`; `POST /staff/{id}/temporary-password`; read-only `/tasks`, `/audit`, `/audit/verify`, `/monitoring/{kind}` (VERIFIED against develop cd99aef) | `npm run verify` passed: 46 test files, 354 tests, lint, 0 raw colours across 233 files, 56/56 contrast, production and mock builds; axe 28/28 on the auth and admin routes at four widths | Mock browser journey: admin lands on /admin, suspends and re-activates an account with a reason, creates staff by email invitation, sees a temporary password once in a dialog; screenshots at 390 and 1440 |
| 4a. Proposals, tasks, policies | complete | `GET /admin/proposals`, `POST /proposals/{id}/approve` and `/reject` (409 STALE_PROPOSAL handled); `POST /admin/tasks`, `GET /tasks/{id}`, `POST /tasks/{id}/status` (incl. CANCEL, escalation reason); `GET /admin/policies`, `PUT /policies/{key}` (VERIFIED against develop cd99aef) | `npm run verify` passed: 49 test files, 415 tests, lint, 0 raw colours across 245 files, 56/56 contrast, production and mock builds; axe 48/48 on auth and admin routes plus the review and policy dialogs at four widths | Mock browser journey at 1440 and 390: stale proposal explained, proposal approved with a note, task created, escalated with a reason, cancelled, policy created with JSON validation |
