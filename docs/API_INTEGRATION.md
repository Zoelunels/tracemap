# API integration

- Base URL: `VITE_API_URL` at build time (public; it is in the bundle). Paths are under `/api/v1`.
- Auth: `Authorization: Bearer <session token>` from `POST /auth/login` or `/auth/register`. A 401 clears the session
  and returns to sign-in.
- Every response is parsed with a zod schema (`src/lib/api/schemas.ts`). A mismatch is a `CONTRACT` error.
- Errors have one shape: `{ error: { code, message, requestId, details? } }`. The UI adds plain explanations for
  `OVERRIDE_REQUIRED`, `FORBIDDEN`, `RATE_LIMITED`, `PAYLOAD_TOO_LARGE`, names the rule and location of a rejected
  specification (`INVALID_SPEC` with `details.code` and `details.pointer`), and lists unknown operations and manifest
  problems.
- Gate checks: 200 and 422 both carry a result (see [ARCHITECTURE](ARCHITECTURE.md#gate-results)).
- Raw documents: `GET …/versions/{id}/spec` is read as text and offered as a download.

## Contract check

`docs/openapi.json` is a byte-for-byte copy of the API's generated document. A unit test calls every function in
`src/lib/api/index.ts` and fails if any request's method and path is not in that document; CI's end-to-end job checks
out the API and fails if the copies differ.

## Fixtures

`tests/fixtures/*.json` are real responses captured from the API with the synthetic demo seed (token values replaced
with `redacted-token`). A unit test parses each with its schema and fails if a fixture has no schema test.
