import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { ApiError, createClient, errorMessage } from "../../src/lib/api/client.ts";
import * as S from "../../src/lib/api/schemas.ts";
import { MAX_SPEC_BYTES, readFileText } from "../../src/lib/files.ts";
import { formatDateTime, shortHash, splitKey } from "../../src/lib/format.ts";
import { layout, levels } from "../../src/lib/graph.ts";
import { safeNext } from "../../src/lib/nav.ts";
import { can, canWriteTeam } from "../../src/lib/permissions.ts";

vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

const fx = (n: string) => JSON.parse(readFileSync(`tests/fixtures/${n}.json`, "utf8"));

describe("response schemas accept responses captured from the real API", () => {
  const cases: [string, { parse: (v: unknown) => unknown }][] = [
    ["login", S.LoginResponse],
    ["me", S.Me],
    ["rules", S.Rules],
    ["orgs", S.OrgList],
    ["org", S.OrgDetail],
    ["org-viewer", S.OrgDetail],
    ["org-maintainer", S.OrgDetail],
    ["members", S.Members],
    ["teams", S.Teams],
    ["services", S.Services],
    ["service-orders", S.ServiceDetail],
    ["service-orders-viewer", S.ServiceDetail],
    ["service-checkout", S.ServiceDetail],
    ["apis", S.Apis],
    ["api-orders", S.ApiDetail],
    ["api-orders-viewer", S.ApiDetail],
    ["api-consumers", S.Consumers],
    ["version", S.VersionDetail],
    ["compare", S.Comparison],
    ["reports-api", S.ReportPage],
    ["reports-recent", S.ReportPage],
    ["report-fail", S.Report],
    ["report-pass", S.Report],
    ["dependencies", S.Dependencies],
    ["graph", S.Graph],
    ["audit", S.AuditPage],
    ["tokens", S.Tokens],
    ["token-created", S.TokenCreated],
    ["check-fail", S.CheckResult],
    ["check-invalid", S.CheckResult],
    ["upload-draft", S.Uploaded],
    ["published-override", S.Published],
    ["error-override-required", S.ApiErrorBody],
    ["error-not-found", S.ApiErrorBody],
  ];
  it.each(cases)("%s", (name, schema) => {
    expect(() => schema.parse(fx(name))).not.toThrow();
  });
  it("every captured fixture is covered by a schema test", () => {
    const files = readdirSync("tests/fixtures").map((f) => f.replace(/\.json$/, ""));
    expect(files.sort()).toEqual(cases.map(([n]) => n).sort());
  });
  it("tokens never reach the fixtures", () => {
    for (const f of readdirSync("tests/fixtures"))
      expect(readFileSync(`tests/fixtures/${f}`, "utf8")).not.toMatch(/tm_[A-Za-z0-9_-]{43}/);
    expect(fx("token-created").token).toBe("redacted-token");
  });
  it("a response with a missing field is rejected, not silently accepted", () => {
    const { blocking: _, ...broken } = fx("check-fail");
    expect(S.CheckResult.safeParse(broken).success).toBe(false);
  });
});

describe("gate results from the client", () => {
  const client = (status: number, body: unknown) =>
    createClient({
      baseUrl: "http://api.test",
      getToken: () => "t",
      fetch: async () => new Response(JSON.stringify(body), { status }),
    });
  it("a 422 invalid result is a result to show, never thrown away or turned into a pass", async () => {
    const r = await client(422, fx("check-invalid")).postResult("/x", {}, S.CheckResult, [422]);
    expect(r.outcome).toBe("invalid");
    expect(r.passing).toBe(false);
  });
  it("other non-2xx answers are still errors", async () => {
    await expect(
      client(500, { error: { code: "INTERNAL", message: "boom" } }).postResult("/x", {}, S.CheckResult, [422]),
    ).rejects.toBeInstanceOf(ApiError);
  });
  it("a 422 body that is not a gate result is a contract error", async () => {
    await expect(
      client(422, { error: { code: "INVALID_SPEC", message: "x" } }).postResult("/x", {}, S.CheckResult, [422]),
    ).rejects.toMatchObject({ code: "CONTRACT" });
  });
  it("text() returns the raw document unparsed", async () => {
    const c = createClient({
      baseUrl: "http://api.test",
      getToken: () => null,
      fetch: async () => new Response("openapi: 3.1.0\n", { status: 200 }),
    });
    expect(await c.text("/spec")).toBe("openapi: 3.1.0\n");
  });
});

describe("error messages", () => {
  it("a rejected specification names the rule and the location", () => {
    const e = new ApiError(422, "INVALID_SPEC", "The specification was rejected", {
      code: "REMOTE_REF",
      pointer: "/paths/~1a/get",
    });
    expect(errorMessage(e)).toBe("The specification was rejected (REMOTE_REF at /paths/~1a/get)");
  });
  it("unknown operations in a dependency are listed", () => {
    const e = new ApiError(400, "VALIDATION_ERROR", "Some operations do not exist", { unknown: ["GET /nope"] });
    expect(errorMessage(e)).toBe("Some operations do not exist: GET /nope");
  });
  it("manifest problems are listed per entry", () => {
    const e = new ApiError(400, "VALIDATION_ERROR", "Manifest rejected", {
      problems: [{ api: "orders/orders-api", error: "unknown operations", unknown: ["GET /x"] }],
    });
    expect(errorMessage(e)).toBe("Manifest rejected: orders/orders-api: unknown operations (GET /x)");
  });
  it("OVERRIDE_REQUIRED is explained", () => {
    expect(errorMessage(new ApiError(409, "OVERRIDE_REQUIRED", "raw"))).toMatch(/owner or admin/);
  });
});

describe("permissions", () => {
  const owner = S.OrgDetail.parse(fx("org"));
  const viewer = S.OrgDetail.parse(fx("org-viewer"));
  const maintainer = S.OrgDetail.parse(fx("org-maintainer"));
  it("follows the permissions the API reports", () => {
    expect(can(owner, "version.override")).toBe(true);
    expect(can(viewer, "gate.run")).toBe(true);
    expect(can(viewer, "service.write")).toBe(false);
    expect(can(maintainer, "version.override")).toBe(false);
    expect(can(null, "org.read")).toBe(false);
  });
  it("maintainers write only their own teams' services", () => {
    expect(canWriteTeam(maintainer, maintainer.teamIds[0]!)).toBe(true);
    expect(canWriteTeam(maintainer, "another-team")).toBe(false);
    expect(canWriteTeam(owner, "another-team")).toBe(true);
    expect(canWriteTeam(viewer, "any")).toBe(false);
  });
});

describe("dependency map layout", () => {
  const n = (id: string) => ({ id, name: id });
  it("puts consumers left of their providers", () => {
    const l = levels(
      [n("web"), n("bff"), n("orders")],
      [
        { from: "web", to: "bff" },
        { from: "bff", to: "orders" },
      ],
    );
    expect([l.get("orders"), l.get("bff"), l.get("web")]).toEqual([0, 1, 2]);
  });
  it("terminates on cycles and self-loops", () => {
    const nodes = [n("a"), n("b"), n("c")];
    const l = levels(nodes, [
      { from: "a", to: "b" },
      { from: "b", to: "a" },
      { from: "c", to: "c" },
      { from: "b", to: "c" },
    ]);
    expect(l.size).toBe(3);
  });
  it("handles a large cyclic graph quickly", () => {
    const nodes = Array.from({ length: 2000 }, (_, i) => n(`s${i}`));
    const edges = nodes.map((x, i) => ({ from: x.id, to: `s${(i + 1) % 2000}` }));
    const t0 = performance.now();
    const L = layout(nodes, edges);
    expect(L.nodes).toHaveLength(2000);
    expect(performance.now() - t0).toBeLessThan(1000);
  });
  it("the demo graph places every service once", () => {
    const g = S.Graph.parse(fx("graph"));
    const L = layout(
      g.services,
      g.edges.map((e) => ({ from: e.consumerServiceId, to: e.providerServiceId })),
    );
    expect(new Set(L.nodes.map((x) => x.id)).size).toBe(g.services.length);
  });
});

describe("helpers", () => {
  it("formats times in UTC", () => {
    expect(formatDateTime("2027-03-15T10:00:00.000Z")).toBe("15 Mar 2027, 10:00 UTC");
    expect(formatDateTime(null)).toBe("");
  });
  it("splits operation keys and treats null as the whole API", () => {
    expect(splitKey("GET /orders/{}")).toEqual({ method: "GET", path: "/orders/{}" });
    expect(splitKey(null)).toEqual({ method: "", path: "(whole API)" });
    expect(shortHash("abcdef0123456789")).toBe("abcdef012345");
  });
  it("only follows same-origin paths after sign-in", () => {
    expect(safeNext("/apis/1")).toBe("/apis/1");
    expect(safeNext("//evil.example")).toBe("/overview");
    expect(safeNext("https://evil.example")).toBe("/overview");
  });
  it("refuses files over the API's size limit before uploading", async () => {
    const big = new File([new Uint8Array(MAX_SPEC_BYTES + 1)], "big.yaml");
    await expect(readFileText(big)).rejects.toThrow(/limit is 2 MiB/);
    expect(await readFileText(new File(["openapi: 3.1.0"], "s.yaml"))).toBe("openapi: 3.1.0");
  });
});
