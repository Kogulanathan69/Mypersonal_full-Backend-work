# Frontend integration gap register

| # | Gap | Affects | Needed from | Frontend status |
| --- | --- | --- | --- | --- |
| 1 | Latest OpenAPI export of the Captain backend | Every data-driven screen (Phases 03–16) | Captain | Integration boundary in place (ApiClient + zod + contract registry); 0 operations verified |
| 2 | Customer / Admin / Staff / Architect frontend integration guides | Portals, journeys | Captain | Not started (screens would require invented contracts) |
| 3 | Permission matrix with exact permission names | Guards, `*bmHasPermission`, admin roles | Captain | Guards and checker implemented; no permission names hard-coded |
| 4 | Project lifecycle state machine | Dashboard, workspace, next-action logic | Captain | Not started |
| 5 | Auth model: cookie session vs bearer token, refresh, CSRF, error codes (suspended, unverified, locked) | C02–C05, session expiry | Captain | Screens complete; `AUTH_API` returns truthful "not connected"; 401-on-login suppression ready |
| 6 | Correlation-id header name and ProblemDetails shape | Error reporting | Backend | Assumed `X-Correlation-ID` and RFC 9457; marked ASSUMPTION in code |
| 7 | Reachable backend URL for live E2E | Phase 16 real-backend tests | Captain | Workspace cannot reach a localhost backend on the Captain's PC; tests must run on a team machine |
| 8 | Support contact channel | /contact | BuildMind team | Page states it is not yet published |
| 9 | Final privacy policy and terms text | /privacy, /terms | Legal / Captain | Marked "Draft — pending legal review" |
| 10 | Brand font confirmation | All | Design owner | Poppins provisional |
| 11 | GSAP Standard licence acceptance | Home Page | Captain | Recorded in THREEJS-ASSET-AND-LICENSE-REGISTER.md |
| 12 | Requirement catalogue `GET /projects/{id}/requirements/catalogue` (develop) | Requirements flow | Backend | Not on develop yet; backend port planned. UI shows a not-available state, nothing invented |
| 13 | Customer-readable architect consent policy version (develop) | Architect request creation | Backend | Missing; creation stays blocked, nothing guessed |
| 14 | Mock build keeps demo accounts and passwords in memory only | `npm run start:mock` / mock e2e | Frontend | By design: a full page reload resets demo state and ends the session. The mock backend is excluded from the production build by an angular.json fileReplacement; dist is checked for `DemoPassword` and `demo.test` |
| 15 | Regulation candidate correction `PATCH /admin/regulations/rule-candidates/{id}` and the admin regulatory-constraints list `GET /admin/regulatory-constraints` | Regulations review | Frontend | Contract exists on develop but is outside slice 4b: candidates can be verified, rejected or proposed, not edited in the UI |
| 16 | Publishing a verified regulation needs a second admin | Regulations review | Backend rule | `POST …/publish-proposal` makes the caller the proposer and the backend refuses `CANNOT_REVIEW_OWN_PROPOSAL`, so the UI says another admin must approve it |
| 17 | Rule-candidate list has no total count | Regulations review | Backend | `GET /admin/regulations/rule-candidates` returns an array only, so the UI pages with Previous and Next |
| 18 | Staff views for modules without a staff endpoint: CUSTOMERS, ARCHITECT_DIRECTORY, REQUIREMENT_CATALOGUE | Staff portal | Backend | Develop has no `GET /staff/...` for these modules. Holding them gives no page; REQUIREMENT_CATALOGUE only allows proposing a catalogue draft |
| 19 | Staff rule-candidate detail `GET /staff/regulations/rule-candidates/{id}` | Staff portal | Frontend | The list already carries the source page and excerpt, so no detail page was built |
| 20 | Pydantic accepts `"1"` and `"yes"` for numbers and booleans, the .NET validator does not | Plan editor | Backend | The frontend follows the stricter .NET rule. Two shared fixtures are marked `backendPydanticCoerces` |
| 21 | Instruction refinement (`propose-edit`) still returns a resize command with scale and anchor only | Plan editor | Backend | The page shows it as before, with explicit apply or reject; other commands come from the canvas and forms |
| 22 | Mock plan editor uses a small demo geometry engine | `npm run start:mock` | Frontend | Overlap, topology and opening checks in the demo are simplified. Real previews and validation come from the Python planner |
