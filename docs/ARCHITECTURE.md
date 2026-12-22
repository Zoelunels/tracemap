# Architecture

A static single-page app (SvelteKit with `adapter-static`, fallback `200.html`) that talks to `tracemap-api` over
HTTPS with a bearer token. No server-side code runs here.

```
src/
  lib/
    api/client.ts        fetch wrapper: base URL, bearer token, error shape, zod parsing, 401 handling
    api/schemas.ts       zod schemas for every response (checked against captured real responses)
    api/index.ts         one function per endpoint the app uses
    context.svelte.ts    current organization, its role and permissions (only the id is remembered)
    permissions.ts       can(), canWriteTeam(), role labels and help text
    labels.ts            outcome, severity and status labels, icons and colours
    graph.ts             dependency-map layout (cycle-safe longest-path columns)
    components/          ChangeList, ImpactPanel, GateResult, DependencyMap, TokenPanel, OperationPicker, …
  routes/                overview, services, apis, check, reports, dependencies, graph, teams, members, audit, rules
```

## Data flow

Each page loads through a small `Resource` (loading, error, data; only the latest request wins). Errors are shown
with the API's message and request id and a retry button, never as a blank page. After a change the page reloads what
it shows; the organization summary (counts, own teams) is refreshed separately.

## Gate results

`POST …/check` answers 200 for analysed candidates and 422 for invalid ones. Both carry a full result, so the client
accepts 422 for that one call (`postResult`) and still validates the body; any other status is an error. The UI
always shows *Passing* / *Not passing* in words next to the outcome.

## Permissions in the UI

The API returns the caller's permissions and, for services and APIs, a `canWrite` flag that already accounts for
team ownership. The UI uses only these; it never decides access itself.

## Accessibility

Native `<dialog>` for modals (focus trapped, Escape closes), labels on every control, `aria-live` results, status
shown with words and icons as well as colour (the palette's text/background pairs were checked to at least 4.5:1), the
dependency map is keyboard-operable and has a table equivalent.

## Security

- Token in `sessionStorage` (per tab, cleared on close); sign-out revokes it on the server first.
- `next` after sign-in accepts only same-origin paths.
- Content-Security-Policy with hashed inline script; nginx adds `frame-ancestors 'none'`, `nosniff`, a referrer
  policy and a permissions policy.
- Raw specifications are downloaded as files, never rendered as HTML.
