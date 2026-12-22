# Testing

| Layer | Files | What it proves |
| --- | --- | --- |
| Schemas | `tests/unit/models.test.ts` | Every captured real API response parses; a missing field is rejected; no token reaches the fixtures |
| Client | `tests/unit/models.test.ts` | A 422 gate result is a result (never thrown away or turned into a pass); other errors stay errors |
| Helpers | `tests/unit/models.test.ts` | Permissions, error messages, map layout (cycles, self-loops, 2,000 nodes), file size limit, safe redirects |
| Contract | `tests/unit/contract.test.ts` | Every request the app can make exists in the API's OpenAPI document |
| Components and pages | `tests/unit/components.test.ts` | Real pages mounted with real fixtures: gate results, the override flow (owner vs maintainer), read-only views for viewers, upload preview, rejected specs, manifests, tokens, reports, map, rules, audit. Any unmocked request fails the test |
| End to end | `tests/e2e/journey.spec.ts` | Two people in two browsers and a CI token against the real API and PostgreSQL, 15 steps: organization, teams, services, versions, dependencies, failing / warning / invalid checks, override, compare, CI token use and revocation, manifest, map, rules, viewer limits, and the server refusing a viewer's upload |
| Screenshots | `tests/e2e/screenshots.spec.ts` | Read-only tour of the synthetic demo organization for the docs |

Last local run: `vitest` → 79 passed in 3 files; Playwright (Microsoft Edge channel) → 2 passed (journey and
screenshots) against a local API and PostgreSQL 17.

## Run

```sh
bun run lint && bun run typecheck && bun run test && bun run build
```

End to end, with the API running (in `tracemap-api`: `docker compose up -d --build --wait && docker compose run --rm seed`):

```sh
bunx playwright install chromium        # or use an installed browser: PW_CHANNEL=msedge / chrome
E2E_API_URL=http://localhost:8080 bun run e2e
# documentation screenshots of the demo organization:
E2E_SCREENSHOTS=docs/screenshots E2E_DEMO_PASSWORD=<SEED_DEMO_PASSWORD> bun run e2e
```

The journey uses unique names per run, so it can be re-run against the same database.

## CI

`.github/workflows/ci.yml`: lint, types, unit/component/contract tests, build and dependency audit; the Docker image
served read-only and non-root with its headers probed; the end-to-end job (checks out `tracemap-api` with a read-only
deploy key, compares the OpenAPI copies, starts the API with fresh random secrets, seeds the demo, runs Playwright
with no skips allowed and uploads the screenshots); and a full-history gitleaks scan.
