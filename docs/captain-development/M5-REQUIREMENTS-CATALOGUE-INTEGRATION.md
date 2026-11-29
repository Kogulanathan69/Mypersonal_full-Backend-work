# M5 Requirements Catalogue Integration

Date: 2026-11-29

Task: BE-M5-D03 / BE-M5-D05 P0 integration slice

Baseline: `7c42271dbf8379620710a8a7866a3bd46cc7f7fc`

## Completion verdict

The missing backend capability is implemented and verified in the portable Development profile. An authenticated project owner can discover the exact applicable requirements catalogue, use its version and bounds to create revision 1, reload that immutable revision, and receive a conflict for a repeated first-create attempt. Another authenticated account receives the same 404 shape as a missing project.

This closes the backend requirements-initialization blocker. It does not by itself certify the downstream generation, editor, report, or architect journey.

## Existing implementation audit

The following capabilities already existed and were reused:

- `IRequirementCatalogueProvider.GetForProjectAsync` resolves policy independently of client input.
- `PersistentRequirementCatalogueProvider` selects the latest effective `PUBLISHED` catalogue and fails closed on malformed content. Development may fall back to the explicitly labelled configured synthetic file when no published record exists.
- `PUT /api/v1/projects/{id}/requirements` accepts `expectedRevisionId:null` for initial creation.
- `RequirementContractValidator` checks the request against the server-resolved catalogue, including exact catalogue version, floor bounds, room bounds, allowed spaces, relationships, and design method.
- `ValidatedRequirementRevisionWriter` and the owner-protected repository provide immutable revisions and atomic expected-head concurrency.
- Captain authorization uses authenticated identity and fresh authorization versions; no owner ID is accepted from the client.

No usable customer catalogue-discovery endpoint existed before this slice.

## Endpoint inventory

### Discover applicable catalogue

`GET /api/v1/projects/{projectId}/requirements/catalogue`

- Authentication: required.
- Authorization: project owner; authorization is checked before and after catalogue retrieval at the same authorization version.
- Cache: `Cache-Control: no-store`.
- Success: `200 application/json`.
- Invalid project ID: `400 VALIDATION_FAILED`.
- Unauthenticated: `401 UNAUTHENTICATED`.
- Non-owner or missing project: uniform `404 NOT_FOUND`.
- No usable catalogue: `503 REQUIREMENT_CATALOGUE_UNAVAILABLE`.
- Dependency timeout: `504 DEPENDENCY_TIMEOUT`.
- Invalid dependency response: `500 INTERNAL_ERROR`.

Response DTO:

```json
{
  "version": "synthetic-fixture-v1",
  "schemaVersion": "requirements/1",
  "floorCountBounds": { "minimum": 1, "maximum": 1 },
  "rooms": [
    { "roomType": "bedroom", "bounds": { "minimum": 1, "maximum": 4 }, "required": true }
  ],
  "additionalSpaces": [],
  "relationships": [
    { "kind": "adjacent", "directed": false, "allowsSelfReference": false }
  ],
  "designMethods": ["AI_GENERATED"],
  "designMethodPolicyAvailable": true,
  "designMethodRequired": false
}
```

The example reflects the labelled portable fixture observed during verification. Consumers must use the response they receive and must not hard-code these values.

### Create or replace requirements

`PUT /api/v1/projects/{projectId}/requirements`

Initial creation request:

```json
{
  "expectedRevisionId": null,
  "catalogueVersion": "synthetic-fixture-v1",
  "floorCount": 1,
  "groundFloorRooms": [
    { "roomType": "bedroom", "count": 1 },
    { "roomType": "livingRoom", "count": 1 },
    { "roomType": "kitchen", "count": 1 },
    { "roomType": "bathroom", "count": 1 }
  ],
  "additionalSpaces": [],
  "relationships": [],
  "designMethod": null
}
```

- Initial creation: `expectedRevisionId` is explicitly `null`.
- Replacement: `expectedRevisionId` is the exact current revision ID.
- Success: `200` with the complete saved `RequirementRevisionDto`.
- Stale or duplicate first creation: `409 REVISION_CONFLICT`.
- Catalogue changed between discovery and save: `409` with catalogue-version conflict evidence.
- Domain-policy failure: `422 VALIDATION_FAILED` with field-grouped issues.
- Non-owner or missing project: uniform `404 NOT_FOUND`.

Catalogue versions are immutable compatibility keys. Existing requirement revisions retain the version used to validate them. New saves are checked against the currently project-applicable server catalogue; the client cannot select an arbitrary historical or draft version.

### Read current requirements

`GET /api/v1/projects/{projectId}/requirements`

- `200` current immutable revision.
- `204` when the owner has no saved revision.
- Uniform `404` for missing/non-owned project.
- `Cache-Control: no-store`.

## Security and concurrency evidence

- Anonymous requests are rejected by the route authorization policy.
- Project identity is parsed server-side; client owner fields are not accepted.
- Catalogue content is released only after a final fresh owner authorization check.
- Authorization denial or version change during the read returns 404 without catalogue content.
- Cross-account live catalogue access returned 404.
- Initial creation is atomic; a second `expectedRevisionId:null` request returned 409.
- No database migration or protected shared persistence contract changed.

## Verification

- WSL .NET 10 Release API build: passed, 0 warnings, 0 errors.
- `BuildMind.Requirements.Tests`: 499/499 passed.
- Focused `RequirementsEndpointTests`: 66/66 passed.
- Full solution Release build: passed, 0 warnings and 0 errors.
- Full solution test attempt: requirements 499/499, reports 163 passed/1 existing skip, workflow 197/197, application unit 270/270, and infrastructure 1276 passed/3 failed.
- The three full-infrastructure failures are outside this M5 diff: one deterministic pre-existing M2 assertion about `legal_boundary_verified` (reproduced alone), plus two host-creation failures after the WSL inotify-instance limit was exhausted. The focused M5 HTTP suite passed after and before that aggregate run.
- Portable Swagger route count: 149 (previously 148).
- Disposable live workflow: registration 201, catalogue 200, initial requirements save 200/revision 1, reload identity match, repeated initial save 409, other-owner catalogue read 404.

## Frontend handoff

1. Call catalogue discovery only after an authenticated project is selected.
2. Render room/floor/space/relationship/design choices exclusively from the returned DTO.
3. Send the returned `version` unchanged as `catalogueVersion`.
4. Send every required snapshot field, including explicit empty arrays and nullable `designMethod`.
5. Use `expectedRevisionId:null` only when GET requirements returned 204.
6. On 409, reload both catalogue and requirements before allowing another save.
7. Do not persist or present a cached catalogue after 404/503/504.

## Remaining dependencies

- Frontend must consume this endpoint and complete its first-time requirements form.
- M6 generation still needs live verification from the exact saved land and requirements revision IDs.
- M3 editor/confirmation and M5 report workflow remain downstream acceptance gates.
- Production requires an approved published catalogue and normal deployment review; the labelled synthetic Development fixture is not production product approval.
