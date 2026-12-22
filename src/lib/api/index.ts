import { z } from "zod";
import { session } from "../session.svelte.ts";
import { createClient } from "./client.ts";
import * as S from "./schemas.ts";

export * from "./schemas.ts";

export const http = createClient({
  getToken: () => session.token,
  onUnauthenticated: () => {
    if (session.token && typeof window !== "undefined" && !window.location.pathname.startsWith("/login")) {
      session.clear();
      window.location.assign("/login?expired=1");
    }
  },
});

type Q = Record<string, string | number | boolean | undefined | null>;
/** Query string without empty values. */
export function qs(q: Q = {}): string {
  const p = new URLSearchParams();
  for (const [k, v] of Object.entries(q)) if (v !== undefined && v !== null && v !== "") p.set(k, String(v));
  const str = p.toString();
  return str ? `?${str}` : "";
}

const Empty = z.unknown();
const o = (org: string) => `/orgs/${org}`;
const a = (org: string, api: string) => `${o(org)}/apis/${api}`;
type Body = Record<string, unknown>;

/**
 * A gate check returns its result with 200 (analysis ran) or 422 (invalid candidate). Both are results to show, not
 * errors, so the 422 body is parsed as a CheckResult too. Anything else (401, 404, 429, 500) is an error.
 */
const check = (org: string, api: string, body: { spec: string; label?: string }) =>
  http.postResult(`${a(org, api)}/check`, body, S.CheckResult, [422]);

/**
 * One function per API call the app makes. Every path here is checked against the backend's OpenAPI document in
 * tests/unit/contract.test.ts, so a renamed or removed endpoint fails the unit tests, not a user.
 */
export const api = {
  auth: {
    register: (body: { email: string; name: string; password: string }) =>
      http.post("/auth/register", body, S.LoginResponse),
    login: (body: { email: string; password: string }) => http.post("/auth/login", body, S.LoginResponse),
    logout: () => http.post("/auth/logout", {}, Empty),
    me: () => http.get("/auth/me", S.Me),
  },
  meta: {
    rules: () => http.get("/rules", S.Rules),
  },
  orgs: {
    list: () => http.get("/orgs", S.OrgList),
    create: (body: { name: string }) => http.post("/orgs", body, S.OrgCreated),
    get: (org: string) => http.get(o(org), S.OrgDetail),
    audit: (org: string, q: Q = {}) => http.get(`${o(org)}/audit${qs(q)}`, S.AuditPage),
    graph: (org: string) => http.get(`${o(org)}/graph`, S.Graph),
    reports: (org: string, q: Q = {}) => http.get(`${o(org)}/reports${qs(q)}`, S.ReportPage),
    report: (org: string, id: string) => http.get(`${o(org)}/reports/${id}`, S.Report),
  },
  members: {
    list: (org: string) => http.get(`${o(org)}/members`, S.Members),
    add: (org: string, body: { email: string; role: S.Role }) => http.post(`${o(org)}/members`, body, Empty),
    setRole: (org: string, userId: string, role: S.Role) => http.patch(`${o(org)}/members/${userId}`, { role }, Empty),
    remove: (org: string, userId: string) => http.del(`${o(org)}/members/${userId}`, Empty),
  },
  teams: {
    list: (org: string) => http.get(`${o(org)}/teams`, S.Teams),
    create: (org: string, body: { name: string; description?: string }) =>
      http.post(`${o(org)}/teams`, body, S.Created),
    addMember: (org: string, team: string, userId: string) =>
      http.post(`${o(org)}/teams/${team}/members`, { userId }, Empty),
    removeMember: (org: string, team: string, userId: string) =>
      http.del(`${o(org)}/teams/${team}/members/${userId}`, Empty),
  },
  services: {
    list: (org: string) => http.get(`${o(org)}/services`, S.Services),
    create: (org: string, body: { name: string; teamId: string; description?: string }) =>
      http.post(`${o(org)}/services`, body, S.Created),
    get: (org: string, id: string) => http.get(`${o(org)}/services/${id}`, S.ServiceDetail),
    update: (org: string, id: string, body: Body) => http.patch(`${o(org)}/services/${id}`, body, Empty),
    createApi: (org: string, id: string, body: { name: string; description?: string; gatePolicy: S.GatePolicy }) =>
      http.post(`${o(org)}/services/${id}/apis`, body, S.Created),
    manifest: (org: string, id: string, dependencies: { api: string; operations?: string[] | null }[]) =>
      http.put(`${o(org)}/services/${id}/manifest`, { dependencies }, S.ManifestResult),
    tokens: (org: string, id: string) => http.get(`${o(org)}/services/${id}/tokens`, S.Tokens),
    createToken: (org: string, id: string, body: { name: string; scopes: S.Scope[]; expiresInDays?: number }) =>
      http.post(`${o(org)}/services/${id}/tokens`, body, S.TokenCreated),
    revokeToken: (org: string, tokenId: string) => http.del(`${o(org)}/tokens/${tokenId}`, Empty),
  },
  apis: {
    list: (org: string) => http.get(`${o(org)}/apis`, S.Apis),
    get: (org: string, id: string) => http.get(a(org, id), S.ApiDetail),
    update: (org: string, id: string, body: { description?: string; gatePolicy?: S.GatePolicy }) =>
      http.patch(a(org, id), body, Empty),
    consumers: (org: string, id: string) => http.get(`${a(org, id)}/consumers`, S.Consumers),
    upload: (org: string, id: string, body: { label: string; spec: string }) =>
      http.post(`${a(org, id)}/versions`, body, S.Uploaded),
    version: (org: string, id: string, v: string) => http.get(`${a(org, id)}/versions/${v}`, S.VersionDetail),
    spec: (org: string, id: string, v: string) => http.text(`${a(org, id)}/versions/${v}/spec`),
    discard: (org: string, id: string, v: string) => http.del(`${a(org, id)}/versions/${v}`, Empty),
    publish: (org: string, id: string, v: string, overrideReason?: string) =>
      http.post(`${a(org, id)}/versions/${v}/publish`, overrideReason ? { overrideReason } : {}, S.Published),
    setStatus: (org: string, id: string, v: string, status: "published" | "deprecated" | "retired") =>
      http.post(`${a(org, id)}/versions/${v}/status`, { status }, Empty),
    compare: (org: string, id: string, base: string, head: string) =>
      http.get(`${a(org, id)}/compare${qs({ base, head })}`, S.Comparison),
    check,
    reports: (org: string, id: string, q: Q = {}) => http.get(`${a(org, id)}/reports${qs(q)}`, S.ReportPage),
  },
  dependencies: {
    list: (org: string, q: Q = {}) => http.get(`${o(org)}/dependencies${qs(q)}`, S.Dependencies),
    create: (org: string, body: { consumerServiceId: string; apiId: string; operations?: string[] | null }) =>
      http.post(`${o(org)}/dependencies`, body, S.DependencyCreated),
    remove: (org: string, id: string) => http.del(`${o(org)}/dependencies/${id}`, Empty),
  },
};
