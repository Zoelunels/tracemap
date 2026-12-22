# Contributing

1. `bun install`; for end-to-end tests start the API first ([docs/TESTING.md](docs/TESTING.md)).
2. Every API call goes through `src/lib/api/index.ts` with a zod schema from `src/lib/api/schemas.ts`. A response
   that does not match is shown as a contract error, never used half-parsed.
3. When the API changes, copy its `docs/openapi.json` here byte for byte and recapture the fixtures with
   `bun scripts/capture-fixtures.ts ../fe/tests/fixtures` in the API repository. Never edit fixtures by hand.
4. Permissions only decide what is shown; the API enforces them. Use `ctx.can(...)` and the `canWrite` flags the API
   returns, never role names scattered through pages.
5. Every status is shown with words and an icon, never with colour alone.
6. Before pushing: `bun run lint && bun run typecheck && bun run test && bun run build`. Never skip or weaken a test.
7. No backend code, private configuration or secrets in this repository: it is public.
