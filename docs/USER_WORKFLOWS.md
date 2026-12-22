# User workflows

Roles come from the API (`GET /orgs/{org}` returns the caller's role and permissions). The UI hides what a role cannot
do; the API refuses it regardless.

## API owner (maintainer of the providing team)

1. **Services → the service → New API.** Choose the gate policy: *fail on any breaking change* (default) or *fail only
   when a consumer is affected*.
2. **API page → Upload version.** Paste or load the OpenAPI document and give it a semantic version. It becomes a
   draft, and a preview lists every change (rule, severity, location) and the affected services before anything is
   published.
3. **Publish.** If the draft breaks something without a major version bump, publishing is refused with the counts and
   the number of affected services. An owner or admin can publish anyway with a written reason (10–500 characters),
   which is shown on the version and kept in the audit log; a maintainer is told to ask one, or to bump the major
   version.
4. **Deprecate / retire / un-deprecate** published versions; discard drafts.
5. **Compare** any two versions, with impact.
6. **CI token** (service page): choose scopes (`check`, `upload`, `manifest`) and an expiry. The secret is shown once.
   Pipelines use it with the gate script; revoking it stops them at the next request.

## Consumer team

1. **Service page → Declare dependency**: pick the API, then either the whole API or specific operations from the
   provider's real operation list.
2. **Edit manifest**: the same as a JSON document (`service/api` plus operations as `METHOD /path` or operationIds).
   The whole manifest is accepted or rejected; unknown APIs and operations are listed. Pipelines submit it with a
   `manifest` token.
3. Manual dependencies can be removed one by one; manifest ones change only with the next manifest.

## Anyone in the organization (including viewers)

- **Run a check**: pick an API, paste a candidate, optionally a label. The result says *Passing* or *Not passing* in
  words, the outcome, the reason, the blocking changes, all changes and the impact with paths. An unreadable
  candidate shows the error code and location (for example `REMOTE_REF at /components/schemas/Money`).
- **Reports**: every check and publish, as stored, newest first.
- **Dependency map**: providers on the right, consumers to the left; select a service to highlight its neighbours.
  Edges are also listed as a table.
- **Rule catalogue**: every rule, its severity and trigger, filterable.

## Owners and admins

- **Members**: add an existing account by email with a role; change roles (only owners grant ownership); remove.
- **Teams**: create teams and set their members; maintainers act on their own teams' services.
- **Audit log**: every change, publish, override and gate check, by person or token.
