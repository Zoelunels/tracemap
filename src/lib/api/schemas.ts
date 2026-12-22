import { z } from "zod";

/**
 * Response schemas for the TraceMap API. They follow docs/openapi.json and the fixtures captured from the real API
 * (tests/fixtures). Unknown extra fields are dropped; a missing or mistyped field is a contract error, shown as such.
 */
const id = z.string();
const ts = z.string();
const n = z.number();
const s = z.string();
const nul = <T extends z.ZodType>(t: T) => t.nullable();
const page = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item), total: n, limit: n, offset: n });

export const ApiErrorBody = z.object({
  error: z.object({ code: s, message: s, requestId: s.optional(), details: z.unknown().optional() }),
});

export const Role = z.enum(["owner", "admin", "maintainer", "viewer"]);
export type Role = z.infer<typeof Role>;
export const Severity = z.enum(["breaking", "potentially_breaking", "non_breaking", "unknown"]);
export type Severity = z.infer<typeof Severity>;
export const Outcome = z.enum([
  "pass",
  "warn",
  "fail",
  "inconclusive",
  "invalid",
  "error",
  "published",
  "published_override",
]);
export type Outcome = z.infer<typeof Outcome>;
export const GatePolicy = z.enum(["any_breaking", "consumers_only"]);
export type GatePolicy = z.infer<typeof GatePolicy>;
export const VersionStatus = z.enum(["draft", "published", "deprecated", "retired"]);
export type VersionStatus = z.infer<typeof VersionStatus>;
export const Scope = z.enum(["check", "manifest", "upload"]);
export type Scope = z.infer<typeof Scope>;

export const User = z.object({ id, email: s, name: s });
export type User = z.infer<typeof User>;
export const LoginResponse = z.object({ token: s, expiresAt: ts, user: User });
export const Me = z.object({ user: User });

export const Rule = z.object({
  id: s,
  title: s,
  context: z.enum(["operation", "request", "response", "analysis"]),
  severity: Severity,
  trigger: s,
  cases: z.array(s),
});
export type Rule = z.infer<typeof Rule>;
export const Rules = z.object({ items: z.array(Rule) });

export const OrgSummary = z.object({ id, name: s, role: Role, demo: z.boolean() });
export type OrgSummary = z.infer<typeof OrgSummary>;
export const OrgList = z.object({ items: z.array(OrgSummary) });
export const OrgCreated = z.object({ id, name: s, role: Role });
export const OrgDetail = z.object({
  id,
  name: s,
  demo: z.boolean(),
  role: Role,
  teamIds: z.array(id),
  permissions: z.array(s),
  counts: z.object({ services: n, apis: n, dependencies: n, members: n }),
});
export type OrgDetail = z.infer<typeof OrgDetail>;

export const Member = z.object({ userId: id, name: s, email: s, role: Role, teams: z.array(s) });
export type Member = z.infer<typeof Member>;
export const Members = z.object({ items: z.array(Member) });
export const Team = z.object({ id, name: s, description: nul(s), members: n, services: n });
export type Team = z.infer<typeof Team>;
export const Teams = z.object({ items: z.array(Team) });
export const Created = z.object({ id, name: s });

export const ServiceSummary = z.object({
  id,
  name: s,
  description: nul(s),
  teamId: id,
  teamName: s,
  apis: n,
  consumes: n,
  consumers: n,
});
export type ServiceSummary = z.infer<typeof ServiceSummary>;
export const Services = z.object({ items: z.array(ServiceSummary) });

const Source = z.enum(["manual", "manifest"]);
export const Dependency = z.object({
  id,
  consumerServiceId: id,
  consumerServiceName: s,
  apiId: id,
  apiName: s,
  providerServiceId: id,
  providerServiceName: s,
  operationKey: nul(s),
  source: Source,
  manifestId: nul(id),
  createdAt: ts,
});
export type Dependency = z.infer<typeof Dependency>;
export const Dependencies = z.object({ items: z.array(Dependency) });

export const ServiceDetail = z.object({
  id,
  name: s,
  description: nul(s),
  teamId: id,
  teamName: s,
  createdAt: ts,
  canWrite: z.boolean(),
  apis: z.array(z.object({ id, name: s, description: nul(s), gatePolicy: GatePolicy, latest: nul(s) })),
  consumes: z.array(
    z.object({
      id,
      apiId: id,
      apiName: s,
      providerServiceId: id,
      providerServiceName: s,
      operationKey: nul(s),
      source: Source,
    }),
  ),
  consumedBy: z.array(
    z.object({
      id,
      apiId: id,
      apiName: s,
      consumerServiceId: id,
      consumerServiceName: s,
      operationKey: nul(s),
      source: Source,
    }),
  ),
  manifest: nul(z.object({ id, entries: n, contentHash: s, createdAt: ts })),
});
export type ServiceDetail = z.infer<typeof ServiceDetail>;

export const ApiSummary = z.object({
  id,
  name: s,
  gatePolicy: GatePolicy,
  serviceId: id,
  serviceName: s,
  latest: nul(s),
  consumers: n,
});
export type ApiSummary = z.infer<typeof ApiSummary>;
export const Apis = z.object({ items: z.array(ApiSummary) });

export const VersionSummary = z.object({
  id,
  label: s,
  status: VersionStatus,
  title: s,
  operationCount: n,
  contentHash: s,
  overrideReason: nul(s),
  createdAt: ts,
  publishedAt: nul(ts),
});
export type VersionSummary = z.infer<typeof VersionSummary>;
export const ApiDetail = z.object({
  id,
  name: s,
  serviceId: id,
  serviceName: s,
  teamId: id,
  gatePolicy: GatePolicy,
  description: nul(s),
  createdAt: ts,
  canWrite: z.boolean(),
  versions: z.array(VersionSummary),
});
export type ApiDetail = z.infer<typeof ApiDetail>;

export const Operation = z.object({
  key: s,
  method: s,
  path: s,
  operationId: nul(s),
  summary: nul(s),
  deprecated: z.boolean(),
});
export const VersionDetail = VersionSummary.extend({
  format: z.enum(["json", "yaml"]),
  createdByName: nul(s),
  createdByTokenName: nul(s),
  publishedByName: nul(s),
  operations: z.array(Operation),
});
export type VersionDetail = z.infer<typeof VersionDetail>;

export const Change = z.object({
  rule: s,
  severity: Severity,
  operation: nul(s),
  path: nul(s),
  method: nul(s),
  location: nul(s),
  component: s.optional(),
  message: s,
  before: z.unknown().optional(),
  after: z.unknown().optional(),
});
export type Change = z.infer<typeof Change>;
export const Counts = z.object({ breaking: n, potentially_breaking: n, non_breaking: n, unknown: n });
export type Counts = z.infer<typeof Counts>;
export const Diff = z.object({ changes: z.array(Change), complete: z.boolean(), counts: Counts });
export type Diff = z.infer<typeof Diff>;

const ServiceRef = z.object({ id, name: s });
export type ServiceRef = z.infer<typeof ServiceRef>;
export const Impact = z.object({
  direct: z.array(
    z.object({
      service: ServiceRef,
      wholeApi: z.boolean(),
      worst: Severity,
      changes: z.array(z.object({ operation: nul(s), rule: s, severity: Severity, location: nul(s) })),
    }),
  ),
  indirect: z.array(z.object({ service: ServiceRef, path: z.array(ServiceRef), through: ServiceRef, worst: Severity })),
  truncated: z.boolean(),
});
export type Impact = z.infer<typeof Impact>;

export const Consumers = z.object({
  direct: z.array(z.object({ service: ServiceRef, operations: z.array(nul(s)) })),
  indirect: z.array(z.object({ service: ServiceRef, path: z.array(ServiceRef), through: ServiceRef })),
  truncated: z.boolean(),
});
export type Consumers = z.infer<typeof Consumers>;

export const Preview = z.object({
  base: nul(z.object({ id, label: s })),
  diff: nul(Diff),
  impact: nul(Impact),
});
export const Uploaded = z.object({
  id,
  label: s,
  status: VersionStatus,
  contentHash: s,
  operationCount: n,
  preview: Preview,
});
export type Uploaded = z.infer<typeof Uploaded>;
export type Published = z.infer<typeof Published>;
export const Published = z.object({
  id,
  label: s,
  status: s,
  outcome: z.enum(["published", "published_override"]),
  reportId: id,
  base: nul(z.object({ id, label: s })),
  diff: nul(Diff).optional(),
  impact: nul(Impact).optional(),
});
export const Comparison = z.object({
  base: z.object({ id, label: s, status: VersionStatus }),
  head: z.object({ id, label: s, status: VersionStatus }),
  diff: Diff,
  impact: Impact,
  canWrite: z.boolean(),
});
export type Comparison = z.infer<typeof Comparison>;

export const CheckResult = z.object({
  outcome: Outcome,
  passing: z.boolean(),
  reason: s,
  blocking: z.array(Change),
  reportId: id,
  api: z.object({ id, name: s, service: s }),
  base: nul(z.object({ id, label: s })),
  candidate: z.object({ label: nul(s), hash: s }),
  complete: z.boolean(),
  counts: nul(Counts),
  changes: z.array(Change),
  impact: nul(Impact),
  error: z.object({ code: s, message: s, pointer: s.optional() }).optional(),
});
export type CheckResult = z.infer<typeof CheckResult>;

/** Stored counts are {} for a first publish or an invalid candidate. */
const StoredCounts = z.object({
  breaking: n.optional(),
  potentially_breaking: n.optional(),
  non_breaking: n.optional(),
  unknown: n.optional(),
});
export const ReportSummary = z.object({
  id,
  kind: z.enum(["publish", "check"]),
  outcome: Outcome,
  reason: s,
  complete: z.boolean(),
  counts: StoredCounts,
  candidateLabel: nul(s),
  createdAt: ts,
  baseLabel: nul(s),
  headLabel: nul(s),
  createdByName: nul(s),
  createdByTokenName: nul(s),
  apiId: id.optional(),
  apiName: s.optional(),
  serviceName: s.optional(),
});
export type ReportSummary = z.infer<typeof ReportSummary>;
export const ReportPage = page(ReportSummary);
export const Report = ReportSummary.extend({
  apiId: id,
  apiName: s,
  serviceName: s,
  baseVersionId: nul(id),
  headVersionId: nul(id),
  candidateHash: nul(s),
  changes: z.array(Change),
  impact: Impact,
});
export type Report = z.infer<typeof Report>;

export const Graph = z.object({
  services: z.array(z.object({ id, name: s, teamName: s })),
  apis: z.array(z.object({ id, name: s, serviceId: id })),
  edges: z.array(
    z.object({
      consumerServiceId: id,
      providerServiceId: id,
      apiId: id,
      dependencies: n,
      wholeApi: z.boolean(),
      sources: z.array(Source),
    }),
  ),
});
export type Graph = z.infer<typeof Graph>;

export const Token = z.object({
  id,
  name: s,
  prefix: s,
  scopes: z.array(Scope),
  createdAt: ts,
  expiresAt: nul(ts),
  lastUsedAt: nul(ts),
  revokedAt: nul(ts),
  createdByName: s,
});
export type Token = z.infer<typeof Token>;
export const Tokens = z.object({ items: z.array(Token) });
export const TokenCreated = z.object({
  id,
  name: s,
  prefix: s,
  scopes: z.array(Scope),
  expiresAt: nul(ts),
  token: s,
});
export type TokenCreated = z.infer<typeof TokenCreated>;
export const ManifestResult = z.object({ manifestId: id, dependencies: n, added: n, removed: n });
export const DependencyCreated = z.object({ created: z.array(z.object({ id, operationKey: nul(s) })) });

export const AuditEvent = z.object({
  id: n,
  actorId: nul(id),
  actorName: s,
  action: s,
  targetType: s,
  targetId: nul(s),
  metadata: z.record(z.string(), z.unknown()),
  requestId: nul(s),
  createdAt: ts,
});
export type AuditEvent = z.infer<typeof AuditEvent>;
export const AuditPage = page(AuditEvent);
