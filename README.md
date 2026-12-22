# TraceMap

[![CI](https://github.com/Zoelunels/tracemap/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/Zoelunels/tracemap/actions/workflows/ci.yml)

The web app of **TraceMap**, an API contract registry. Before a change to an API merges, it shows **whether the
change breaks anyone, and who exactly**: the semantic changes, rule by rule, the services that call a changed
operation, and the services affected through them, each with the dependency path that explains why.

![API page: versions, a comparison with two breaking changes, direct and indirect impact](docs/screenshots/04-api-compare.png)

- **Catalogue**: services, their teams and APIs, versions (`draft → published → deprecated → retired`), and the
  operations of each version.
- **Upload and preview**: a new version becomes a draft, with its changes and impact shown before anyone publishes it.
- **Publish with policy**: a breaking change without a major version bump asks an owner or admin for a reason, which
  is recorded. Maintainers are told who can do it.
- **Run a check**: the same fail-closed gate CI uses. `pass` and `warn` are passing. `fail`, `inconclusive`,
  `invalid` and errors are not, and the page says which one it is and why.
- **Dependencies**: declared by hand (an operation picker reads the provider's real operations) or as a consumer
  manifest. There is also a dependency map, with cycles shown rather than hidden, and a table view of the same edges.
- **Reports, rule catalogue, audit log, teams, members and CI tokens**. A token's secret is shown once.

The API is a separate private repository (`tracemap-api`). This repository holds no backend code or configuration,
only a byte-for-byte copy of the API's OpenAPI document (`docs/openapi.json`), which CI compares with the real one.

> **Status:** not deployed. Local development and CI verification only. Screenshots show the synthetic demo
> organization "Northwind Commerce (synthetic data)": fictional services, teams and people.

## Stack

SvelteKit 3 (static SPA) · Svelte 5 · Tailwind CSS 4 · zod 4 · Vitest + happy-dom · Playwright · Biome · TypeScript.

## Run it

```sh
bun install
cp .env.example .env      # VITE_API_URL, default http://localhost:8080 (the API must allow this origin)
bun run dev               # http://localhost:5173
```

Container: `docker build --build-arg VITE_API_URL=https://api.example.com -t tracemap .` serves the built app with
nginx as a non-root user, with security headers and a hashed Content-Security-Policy.

## Checks

```sh
bun run lint && bun run typecheck && bun run test && bun run build
bun run e2e               # needs a running tracemap-api (docs/TESTING.md)
```

## Documentation

| Document | Contents |
| --- | --- |
| [USER_WORKFLOWS](docs/USER_WORKFLOWS.md) | What each role does, page by page |
| [ARCHITECTURE](docs/ARCHITECTURE.md) | Structure, data flow, permissions in the UI, accessibility |
| [API_INTEGRATION](docs/API_INTEGRATION.md) | Client, schemas, gate results, errors, the contract check |
| [TESTING](docs/TESTING.md) | Unit, component, contract and end-to-end tests |
| [LIMITATIONS](docs/LIMITATIONS.md) | Known gaps |

| | |
| --- | --- |
| ![Overview](docs/screenshots/01-overview.png) | ![A failing gate check](docs/screenshots/05-report-fail.png) |
| ![Dependency map](docs/screenshots/06-dependency-map.png) | ![Rule catalogue](docs/screenshots/07-rules.png) |

## License

MIT
