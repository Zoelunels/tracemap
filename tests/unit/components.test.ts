import { readFileSync } from "node:fs";
import { flushSync, mount, tick, unmount } from "svelte";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../src/lib/api/client.ts";
import { api } from "../../src/lib/api/index.ts";
import * as S from "../../src/lib/api/schemas.ts";
import ChangeList from "../../src/lib/components/ChangeList.svelte";
import GateResult from "../../src/lib/components/GateResult.svelte";
import ImpactPanel from "../../src/lib/components/ImpactPanel.svelte";
import { ctx } from "../../src/lib/context.svelte.ts";
import { session } from "../../src/lib/session.svelte.ts";
import ApiPage from "../../src/routes/apis/[id]/+page.svelte";
import AuditPage from "../../src/routes/audit/+page.svelte";
import CheckPage from "../../src/routes/check/+page.svelte";
import GraphPage from "../../src/routes/graph/+page.svelte";
import OverviewPage from "../../src/routes/overview/+page.svelte";
import ReportPage from "../../src/routes/reports/[id]/+page.svelte";
import RulesPage from "../../src/routes/rules/+page.svelte";
import ServicePage from "../../src/routes/services/[id]/+page.svelte";

// Fixtures are responses captured from the real API with the synthetic demo seed (tokens redacted).
const fx = (n: string) => JSON.parse(readFileSync(`tests/fixtures/${n}.json`, "utf8"));
const nav = vi.hoisted(() => ({ goto: vi.fn() }));
const pageState = vi.hoisted(() => ({ params: {} as Record<string, string>, url: new URL("http://app.test/") }));
vi.mock("$app/navigation", () => nav);
vi.mock("$app/state", () => ({ page: pageState }));

let mounted: ReturnType<typeof mount>[] = [];
function render(component: any, props: Record<string, unknown> = {}) {
  const target = document.createElement("div");
  document.body.append(target);
  mounted.push(mount(component, { target, props }));
  flushSync();
  return target;
}
async function settle() {
  for (let i = 0; i < 10; i++) {
    await new Promise((r) => setTimeout(r, 0));
    await tick();
  }
  flushSync();
}
const text = (el: Element | null) => el?.textContent?.replace(/\s+/g, " ") ?? "";
const q = (el: Element, sel: string) => el.querySelector(sel) as HTMLElement;
const button = (label: string | RegExp) =>
  [...document.querySelectorAll("button")].find((b) =>
    typeof label === "string" ? text(b).trim() === label : label.test(text(b)),
  ) as HTMLButtonElement;
function type(el: HTMLInputElement | HTMLTextAreaElement, value: string) {
  el.value = value;
  el.dispatchEvent(new Event("input", { bubbles: true }));
  flushSync();
}

/** Signs in as one of the demo accounts, with the organization exactly as the API showed it to that role. */
function as(view: "owner" | "maintainer" | "viewer") {
  ctx.list = S.OrgList.parse(fx("orgs")).items;
  ctx.org = S.OrgDetail.parse(fx(view === "owner" ? "org" : `org-${view}`));
  ctx.loaded = true;
  const login = S.LoginResponse.parse(fx("login"));
  session.set("test-token", { ...login.user, id: view === "owner" ? login.user.id : "someone-else" });
}

/** Any request not mocked with vi.spyOn is a test bug: record it and answer 404. */
const unmocked: string[] = [];
beforeEach(() => {
  unmocked.length = 0;
  vi.stubGlobal("fetch", async (url: string) => {
    unmocked.push(String(url));
    return new Response("{}", { status: 404 });
  });
  as("owner");
  vi.spyOn(ctx, "refresh").mockResolvedValue(undefined);
  pageState.params = {};
  pageState.url = new URL("http://app.test/");
  nav.goto.mockClear();
});
afterEach(() => {
  expect(unmocked).toEqual([]);
  vi.unstubAllGlobals();
  for (const m of mounted) void unmount(m);
  mounted = [];
  document.body.innerHTML = "";
  vi.restoreAllMocks();
});

describe("gate result", () => {
  it("a failing check says not passing, lists the blocking rules and who is affected", () => {
    const el = render(GateResult, { result: S.CheckResult.parse(fx("check-fail")) });
    expect(q(el, '[data-testid="gate-result"]').dataset.outcome).toBe("fail");
    expect(text(q(el, '[data-testid="passing"]'))).toBe("Not passing");
    const rules = [...el.querySelectorAll("[data-rule]")].map((x) => (x as HTMLElement).dataset.rule);
    expect(rules).toContain("OP-REMOVED");
    expect(rules).toContain("REQ-PROPERTY-REQUIRED-ADDED");
    expect(text(q(el, '[data-testid="direct"]'))).toContain("checkout-bff");
    // The indirect consumer comes with the path that explains why it is affected.
    expect(text(q(el, '[data-testid="indirect"]'))).toMatch(/web-app.*→.*checkout-bff.*→.*orders/);
  });
  it("an invalid candidate is not passing and shows why, with no changes or impact invented", () => {
    const el = render(GateResult, { result: S.CheckResult.parse(fx("check-invalid")) });
    expect(text(q(el, '[data-testid="passing"]'))).toBe("Not passing");
    expect(text(q(el, '[data-testid="gate-error"]'))).toContain("PARSE_ERROR");
    expect(q(el, '[data-testid="counts"]')).toBeNull();
    expect(q(el, '[data-testid="impact"]')).toBeNull();
  });
  it("says so when the dependency search was cut off", () => {
    const impact = { ...S.CheckResult.parse(fx("check-fail")).impact!, truncated: true };
    const el = render(ImpactPanel, { impact });
    expect(text(el)).toMatch(/stopped at its depth or size limit/);
  });
  it("severity filters hide and show changes", () => {
    const changes = S.CheckResult.parse(fx("check-fail")).changes;
    const el = render(ChangeList, { changes });
    expect(el.querySelectorAll("[data-rule]").length).toBe(changes.length);
    button(/^Breaking/).click();
    flushSync();
    expect(el.querySelectorAll("[data-rule]").length).toBe(changes.filter((c) => c.severity !== "breaking").length);
    expect(button(/^Breaking/).getAttribute("aria-pressed")).toBe("false");
  });
});

describe("run a check", () => {
  it("submits the candidate and shows a 422 invalid result as a result, not a crash", async () => {
    vi.spyOn(api.apis, "list").mockResolvedValue(S.Apis.parse(fx("apis")));
    const check = vi.spyOn(api.apis, "check").mockResolvedValue(S.CheckResult.parse(fx("check-invalid")));
    const el = render(CheckPage);
    await settle();
    const orders = S.Apis.parse(fx("apis")).items[0]!;
    type(q(el, "textarea") as HTMLTextAreaElement, "openapi: [");
    button("Run check").click();
    await settle();
    expect(check).toHaveBeenCalledWith(ctx.id, orders.id, { spec: "openapi: [", label: undefined });
    expect(q(el, '[data-testid="gate-result"]').dataset.outcome).toBe("invalid");
  });
  it("an error answer (not a gate result) is shown as an error", async () => {
    vi.spyOn(api.apis, "list").mockResolvedValue(S.Apis.parse(fx("apis")));
    vi.spyOn(api.apis, "check").mockRejectedValue(new ApiError(429, "RATE_LIMITED", "slow down", undefined, "req-7"));
    const el = render(CheckPage);
    await settle();
    type(q(el, "textarea") as HTMLTextAreaElement, "openapi: 3.1.0");
    button("Run check").click();
    await settle();
    expect(text(q(el, '[role="alert"]'))).toContain("Too many requests");
    expect(q(el, '[data-testid="gate-result"]')).toBeNull();
  });
});

describe("API page", () => {
  const detail = () => S.ApiDetail.parse(fx("api-orders"));
  function mockApi(view = "api-orders") {
    vi.spyOn(api.apis, "get").mockResolvedValue(S.ApiDetail.parse(fx(view)));
    vi.spyOn(api.apis, "consumers").mockResolvedValue(S.Consumers.parse(fx("api-consumers")));
    vi.spyOn(api.apis, "reports").mockResolvedValue(S.ReportPage.parse(fx("reports-api")));
  }
  it("lists versions with their status and the consumers with paths", async () => {
    mockApi();
    pageState.params = { id: detail().id };
    const el = render(ApiPage);
    await settle();
    const rows = [...el.querySelectorAll('[data-testid="versions"] tbody tr')];
    expect(rows.map((r) => (r as HTMLElement).dataset.label)).toEqual(detail().versions.map((v) => v.label));
    expect(text(q(el, '[data-testid="consumers"]'))).toMatch(/web-app.*checkout-bff → orders/);
    expect(el.querySelectorAll('[data-testid="reports"] tbody tr').length).toBe(
      S.ReportPage.parse(fx("reports-api")).items.length,
    );
  });
  it("publishing over breaking changes asks an owner for a reason and sends it", async () => {
    mockApi();
    pageState.params = { id: detail().id };
    const body = fx("error-override-required").error;
    const publish = vi
      .spyOn(api.apis, "publish")
      .mockRejectedValueOnce(new ApiError(409, body.code, body.message, body.details, body.requestId))
      .mockResolvedValueOnce(S.Published.parse(fx("published-override")));
    render(ApiPage);
    await settle();
    button("Publish").click();
    flushSync();
    [...document.querySelectorAll("dialog button")]
      .find((b) => text(b).trim() === "Publish")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();
    expect(text(q(document.body, '[data-testid="override-required"]'))).toContain("2 breaking");
    const go = button("Publish with override");
    expect(go.disabled).toBe(true);
    type(
      q(document.body, '[data-testid="publish-dialog"] textarea') as HTMLTextAreaElement,
      "Coordinated with checkout-bff",
    );
    expect(go.disabled).toBe(false);
    go.click();
    await settle();
    const draft = detail().versions.find((v) => v.status === "draft")!;
    expect(publish).toHaveBeenLastCalledWith(ctx.id, detail().id, draft.id, "Coordinated with checkout-bff");
    expect(text(q(document.body, '[data-testid="notice"]'))).toContain("published with an override");
  });
  it("a maintainer cannot override: the dialog says who can, and offers no button", async () => {
    as("maintainer");
    vi.spyOn(ctx, "refresh").mockResolvedValue(undefined);
    mockApi();
    pageState.params = { id: detail().id };
    const body = fx("error-override-required").error;
    vi.spyOn(api.apis, "publish").mockRejectedValue(new ApiError(409, body.code, body.message, body.details));
    render(ApiPage);
    await settle();
    button("Publish").click();
    flushSync();
    [...document.querySelectorAll("dialog button")]
      .find((b) => text(b).trim() === "Publish")!
      .dispatchEvent(new MouseEvent("click", { bubbles: true }));
    await settle();
    expect(text(q(document.body, '[data-testid="publish-dialog"]'))).toMatch(/Only an owner or admin/);
    expect(button("Publish with override")).toBeUndefined();
  });
  it("a viewer sees no upload, publish or status controls", async () => {
    as("viewer");
    vi.spyOn(ctx, "refresh").mockResolvedValue(undefined);
    mockApi("api-orders-viewer");
    pageState.params = { id: detail().id };
    render(ApiPage);
    await settle();
    expect(button("Upload version")).toBeUndefined();
    expect(button("Publish")).toBeUndefined();
    expect(button("Retire")).toBeUndefined();
    expect(button("Operations")).toBeTruthy();
  });
  it("an upload shows what changed and who is affected before anything is published", async () => {
    mockApi();
    pageState.params = { id: detail().id };
    const upload = vi.spyOn(api.apis, "upload").mockResolvedValue(S.Uploaded.parse(fx("upload-draft")));
    render(ApiPage);
    await settle();
    button("Upload version").click();
    flushSync();
    const dlg = q(document.body, "dialog[open]");
    type(q(dlg, "input.input") as HTMLInputElement, "1.3.0");
    type(q(dlg, "textarea") as HTMLTextAreaElement, "openapi: 3.1.0");
    button("Upload draft").click();
    await settle();
    expect(upload).toHaveBeenCalledWith(ctx.id, detail().id, { label: "1.3.0", spec: "openapi: 3.1.0" });
    const preview = q(document.body, '[data-testid="upload-preview"]');
    expect(text(preview)).toContain("Compared with 1.1.0");
    expect(text(preview)).toContain("checkout-bff");
  });
  it("a rejected specification shows the rule it broke", async () => {
    mockApi();
    pageState.params = { id: detail().id };
    vi.spyOn(api.apis, "upload").mockRejectedValue(
      new ApiError(422, "INVALID_SPEC", "The specification was rejected", {
        code: "REMOTE_REF",
        pointer: "/components/schemas/A",
      }),
    );
    render(ApiPage);
    await settle();
    button("Upload version").click();
    flushSync();
    const dlg = q(document.body, "dialog[open]");
    type(q(dlg, "input.input") as HTMLInputElement, "1.3.0");
    type(q(dlg, "textarea") as HTMLTextAreaElement, "x");
    button("Upload draft").click();
    await settle();
    expect(text(q(dlg, '[role="alert"]'))).toContain("REMOTE_REF at /components/schemas/A");
  });
});

describe("service page", () => {
  it("a viewer gets a read-only view without dependency or token controls", async () => {
    as("viewer");
    vi.spyOn(ctx, "refresh").mockResolvedValue(undefined);
    const svc = S.ServiceDetail.parse(fx("service-orders-viewer"));
    vi.spyOn(api.services, "get").mockResolvedValue(svc);
    pageState.params = { id: svc.id };
    const el = render(ServicePage);
    await settle();
    expect(q(el, '[data-testid="read-only"]')).toBeTruthy();
    expect(button("Declare dependency")).toBeUndefined();
    expect(q(el, '[data-testid="tokens"]')).toBeNull();
    expect(text(q(el, '[data-testid="consumed-by"]'))).toContain("checkout-bff");
  });
  it("only manual dependencies can be removed one by one", async () => {
    const svc = S.ServiceDetail.parse(fx("service-checkout"));
    vi.spyOn(api.services, "get").mockResolvedValue(svc);
    vi.spyOn(api.services, "tokens").mockResolvedValue({ items: [] });
    pageState.params = { id: svc.id };
    const el = render(ServicePage);
    await settle();
    const rows = [...el.querySelectorAll('[data-testid="consumes"] tbody tr')];
    expect(rows).toHaveLength(svc.consumes.length);
    rows.forEach((r, i) => {
      const hasRemove = [...r.querySelectorAll("button")].some((b) => text(b).trim() === "Remove");
      expect(hasRemove).toBe(svc.consumes[i]!.source === "manual");
    });
  });
  it("an invalid manifest is refused in the browser without a request", async () => {
    const svc = S.ServiceDetail.parse(fx("service-checkout"));
    vi.spyOn(api.services, "get").mockResolvedValue(svc);
    vi.spyOn(api.services, "tokens").mockResolvedValue({ items: [] });
    const submit = vi.spyOn(api.services, "manifest");
    pageState.params = { id: svc.id };
    render(ServicePage);
    await settle();
    button("Edit manifest").click();
    flushSync();
    type(q(document.body, 'textarea[aria-label="Manifest JSON"]') as HTMLTextAreaElement, "{ not json");
    button("Replace manifest").click();
    await settle();
    expect(submit).not.toHaveBeenCalled();
    expect(text(q(document.body, "dialog[open] [role=alert]"))).toContain("not valid JSON");
  });
  it("a new token's secret is shown once, then hidden", async () => {
    const svc = S.ServiceDetail.parse(fx("service-orders"));
    vi.spyOn(api.services, "get").mockResolvedValue(svc);
    vi.spyOn(api.services, "tokens").mockResolvedValue(S.Tokens.parse(fx("tokens")));
    const created = S.TokenCreated.parse(fx("token-created"));
    const create = vi.spyOn(api.services, "createToken").mockResolvedValue(created);
    pageState.params = { id: svc.id };
    const el = render(ServicePage);
    await settle();
    button("New token").click();
    flushSync();
    type(q(document.body, "dialog[open] input.input") as HTMLInputElement, "orders pipeline");
    button("Create token").click();
    await settle();
    expect(create).toHaveBeenCalledWith(ctx.id, svc.id, {
      name: "orders pipeline",
      scopes: ["check"],
      expiresInDays: 90,
    });
    expect((q(el, '[data-testid="token-secret"] input') as HTMLInputElement).value).toBe(created.token);
    button("I have stored it").click();
    flushSync();
    expect(q(el, '[data-testid="token-secret"]')).toBeNull();
  });
});

describe("other pages", () => {
  it("overview counts reports that are not passing", async () => {
    const reports = S.ReportPage.parse(fx("reports-recent"));
    vi.spyOn(api.orgs, "reports").mockResolvedValue(reports);
    const el = render(OverviewPage);
    await settle();
    const bad = reports.items
      .slice(0, 10)
      .filter((r) => ["fail", "inconclusive", "invalid"].includes(r.outcome)).length;
    expect(text(q(el, '[data-testid="kpi-not-passing"]'))).toContain(String(bad));
    expect(text(q(el, '[data-testid="kpi-services"]'))).toContain(String(ctx.org!.counts.services));
  });
  it("overview shows an error with its request id and a retry", async () => {
    vi.spyOn(api.orgs, "reports").mockRejectedValue(new ApiError(500, "INTERNAL", "Boom", undefined, "req-9"));
    const el = render(OverviewPage);
    await settle();
    expect(text(q(el, '[role="alert"]'))).toContain("req-9");
    expect(button("Retry")).toBeTruthy();
  });
  it("a stored report shows its outcome, changes and impact", async () => {
    const r = S.Report.parse(fx("report-fail"));
    vi.spyOn(api.orgs, "report").mockResolvedValue(r);
    pageState.params = { id: r.id };
    const el = render(ReportPage);
    await settle();
    expect(q(el, '[data-testid="report"]').dataset.outcome).toBe("fail");
    expect(el.querySelectorAll("[data-rule]").length).toBe(r.changes.length);
    expect(text(q(el, '[data-testid="impact"]'))).toContain("checkout-bff");
  });
  it("the dependency map draws every service and highlights neighbours", async () => {
    const g = S.Graph.parse(fx("graph"));
    vi.spyOn(api.orgs, "graph").mockResolvedValue(g);
    const el = render(GraphPage);
    await settle();
    const nodes = [...el.querySelectorAll('[data-testid="dependency-map"] g[role="button"]')];
    expect(nodes).toHaveLength(g.services.length);
    nodes[0]!.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    flushSync();
    expect(nodes[0]!.getAttribute("aria-pressed")).toBe("true");
    expect(el.querySelectorAll('[data-testid="graph-table"] tbody tr').length).toBe(g.edges.length);
  });
  it("the rule catalog lists every rule and filters by search", async () => {
    // (happy-dom cannot select an <option> for Svelte's binding; the severity dropdown is covered in the E2E run.)
    const rules = S.Rules.parse(fx("rules"));
    vi.spyOn(api.meta, "rules").mockResolvedValue(rules);
    const el = render(RulesPage);
    await settle();
    expect(el.querySelectorAll('[data-testid="rules"] li').length).toBe(rules.items.length);
    type(q(el, 'input[type="search"]') as HTMLInputElement, "enum");
    const want = rules.items.filter((r) => `${r.id} ${r.title} ${r.trigger}`.toLowerCase().includes("enum"));
    expect(want.length).toBeGreaterThan(1);
    expect([...el.querySelectorAll('[data-testid="rules"] li')].map((x) => x.id)).toEqual(want.map((r) => r.id));
  });
  it("a viewer is told they cannot read the audit log, and nothing is requested", async () => {
    as("viewer");
    vi.spyOn(ctx, "refresh").mockResolvedValue(undefined);
    const audit = vi.spyOn(api.orgs, "audit");
    const el = render(AuditPage);
    await settle();
    expect(q(el, '[data-testid="permission-denied"]')).toBeTruthy();
    expect(audit).not.toHaveBeenCalled();
  });
});
