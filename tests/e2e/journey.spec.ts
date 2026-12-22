import { expect, test } from "@playwright/test";
import { API, dialog, nav, ordersSpec, person, RUN, register, signIn, versionRow } from "./helpers.ts";

/**
 * The whole TraceMap journey against the real API and PostgreSQL, with two people in two browsers: an owner who
 * registers services and their contracts, and a viewer who is added later. Plus a CI pipeline using a service token.
 */
test("contract journey: org → teams → services → versions → dependencies → gate → override → CI token → roles", async ({
  browser,
  request,
}) => {
  const owner = await person(browser);
  const viewer = await person(browser);
  const ownerEmail = `owner-${RUN}@e2e.tracemap.example`;
  const viewerEmail = `viewer-${RUN}@e2e.tracemap.example`;
  const org = `E2E Shop ${RUN}`;

  await test.step("1. an owner registers and creates an organization", async () => {
    await register(owner, `Olivia Owner ${RUN}`, ownerEmail);
    await owner.getByLabel("Name").fill(org);
    await owner.getByRole("button", { name: "Create" }).click();
    await expect(owner).toHaveURL(/\/overview/);
    await expect(owner.getByTestId("kpi-services")).toContainText("0");
  });

  await test.step("2. teams own services", async () => {
    await nav(owner, "Teams");
    for (const t of ["core", "web"]) {
      await owner.getByRole("button", { name: "New team" }).click();
      await dialog(owner).getByLabel("Name").fill(t);
      await dialog(owner).getByRole("button", { name: "Create team" }).click();
      await expect(owner.getByTestId("team-list")).toContainText(t);
    }
  });

  async function newService(name: string, team: string) {
    await nav(owner, "Services");
    await owner.getByRole("button", { name: "New service" }).click();
    await dialog(owner).getByLabel("Name").fill(name);
    await dialog(owner).getByLabel("Owning team").selectOption({ label: team });
    await dialog(owner).getByRole("button", { name: "Create service" }).click();
    await expect(owner.getByRole("heading", { level: 1, name })).toBeVisible();
  }
  async function newApi(name: string) {
    await owner.getByRole("button", { name: "New API" }).click();
    await dialog(owner).getByLabel("Name").fill(name);
    await dialog(owner).getByRole("button", { name: "Create API" }).click();
    await expect(owner.getByTestId("provides")).toContainText(name);
  }

  await test.step("3. services and APIs: orders (core), checkout and web (web)", async () => {
    await newService("orders", "core");
    await newApi("orders-api");
    await newService("checkout", "web");
    await newApi("checkout-api");
    await newService("storefront", "web");
  });

  await test.step("4. upload 1.0.0 of orders-api and publish it as the first baseline", async () => {
    await nav(owner, "APIs");
    await owner.getByTestId("api-list").getByRole("link", { name: "orders-api", exact: true }).click();
    await owner.getByRole("button", { name: "Upload version" }).click();
    await dialog(owner)
      .getByLabel(/Version label/)
      .fill("1.0.0");
    await dialog(owner)
      .getByLabel(/OpenAPI 3.0 or 3.1 document/)
      .fill(ordersSpec("1.0.0"));
    await dialog(owner).getByRole("button", { name: "Upload draft" }).click();
    await expect(owner.getByTestId("upload-preview")).toContainText("No earlier published version");
    await dialog(owner).getByRole("button", { name: "Done" }).click();
    await versionRow(owner, "1.0.0").getByRole("button", { name: "Publish" }).click();
    await dialog(owner).getByRole("button", { name: "Publish", exact: true }).click();
    await expect(owner.getByTestId("notice")).toContainText("1.0.0 published");
    await expect(versionRow(owner, "1.0.0")).toContainText("Published");
  });

  await test.step("5. checkout declares the two operations it calls; storefront depends on all of checkout-api", async () => {
    await nav(owner, "Services");
    await owner.getByTestId("service-list").getByRole("link", { name: "checkout", exact: true }).click();
    await owner.getByRole("button", { name: "Declare dependency" }).click();
    await dialog(owner).getByLabel("API this service calls").selectOption({ label: "orders/orders-api" });
    await dialog(owner).getByLabel("Only these operations").check();
    const ops = dialog(owner).getByTestId("operation-options");
    await ops.locator("label", { hasText: "createOrder" }).locator("input").check();
    await ops.locator("label", { hasText: "getOrder" }).locator("input").check();
    await dialog(owner).getByRole("button", { name: "Declare" }).click();
    await expect(owner.getByTestId("consumes").locator("tbody tr")).toHaveCount(2);

    await nav(owner, "Services");
    await owner.getByTestId("service-list").getByRole("link", { name: "storefront", exact: true }).click();
    await owner.getByRole("button", { name: "Declare dependency" }).click();
    await dialog(owner).getByLabel("API this service calls").selectOption({ label: "checkout/checkout-api" });
    await expect(dialog(owner)).toContainText("only a whole-API dependency");
    await dialog(owner).getByRole("button", { name: "Declare" }).click();
    await expect(owner.getByTestId("consumes")).toContainText("(whole API)");
  });

  await test.step("6. a breaking candidate fails the gate and names direct and indirect consumers", async () => {
    await nav(owner, "Run a check");
    await owner.getByLabel(/^API/).selectOption({ label: "orders/orders-api (latest 1.0.0)" });
    await owner.getByLabel(/OpenAPI document/).fill(ordersSpec("breaking"));
    await owner.getByRole("button", { name: "Run check" }).click();
    const result = owner.getByTestId("gate-result");
    await expect(result).toHaveAttribute("data-outcome", "fail");
    await expect(owner.getByTestId("passing")).toHaveText("Not passing");
    await expect(owner.getByTestId("direct")).toContainText("checkout");
    await expect(owner.getByTestId("indirect")).toContainText("storefront");
    await expect(owner.getByTestId("indirect")).toContainText(/storefront\s*→\s*checkout\s*→\s*orders/);
  });

  await test.step("7. a major version bump turns the same change into a passing warning", async () => {
    await owner.getByLabel(/Candidate version label/).fill("2.0.0");
    await owner.getByRole("button", { name: "Run check" }).click();
    await expect(owner.getByTestId("gate-result")).toHaveAttribute("data-outcome", "warn");
    await expect(owner.getByTestId("passing")).toHaveText("Passing");
  });

  await test.step("8. a remote $ref is refused: invalid, never passing", async () => {
    await owner.getByLabel(/Candidate version label/).fill("");
    await owner.getByLabel(/OpenAPI document/).fill(ordersSpec("remote-ref"));
    await owner.getByRole("button", { name: "Run check" }).click();
    await expect(owner.getByTestId("gate-result")).toHaveAttribute("data-outcome", "invalid");
    await expect(owner.getByTestId("passing")).toHaveText("Not passing");
    await expect(owner.getByTestId("gate-error")).toContainText("REMOTE_REF");
  });

  await test.step("9. publishing the breaking change as 1.1.0 needs an owner's reason, which is audited", async () => {
    await nav(owner, "APIs");
    await owner.getByTestId("api-list").getByRole("link", { name: "orders-api", exact: true }).click();
    await owner.getByRole("button", { name: "Upload version" }).click();
    await dialog(owner)
      .getByLabel(/Version label/)
      .fill("1.1.0");
    await dialog(owner)
      .getByLabel(/OpenAPI 3.0 or 3.1 document/)
      .fill(ordersSpec("breaking"));
    await dialog(owner).getByRole("button", { name: "Upload draft" }).click();
    await expect(owner.getByTestId("upload-preview")).toContainText("Compared with 1.0.0");
    await expect(owner.getByTestId("upload-preview").getByTestId("direct")).toContainText("checkout");
    await dialog(owner).getByRole("button", { name: "Done" }).click();
    await versionRow(owner, "1.1.0").getByRole("button", { name: "Publish" }).click();
    await dialog(owner).getByRole("button", { name: "Publish", exact: true }).click();
    await expect(owner.getByTestId("override-required")).toContainText("1 breaking");
    await dialog(owner).getByRole("textbox").fill(`Checkout team agreed to send channel (${RUN})`);
    await dialog(owner).getByRole("button", { name: "Publish with override" }).click();
    await expect(owner.getByTestId("notice")).toContainText("published with an override");
    await expect(versionRow(owner, "1.1.0")).toContainText("Override: Checkout team agreed");

    await nav(owner, "Audit log");
    await expect(owner.getByTestId("audit")).toContainText("version.published");
    await expect(owner.getByTestId("audit")).toContainText("Checkout team agreed");
  });

  await test.step("10. compare any two versions on the API page", async () => {
    await nav(owner, "APIs");
    await owner.getByTestId("api-list").getByRole("link", { name: "orders-api", exact: true }).click();
    await owner.getByTestId("compare").getByLabel("Base (old)").selectOption({ label: "1.0.0 (published)" });
    await owner.getByTestId("compare").getByLabel("Head (new)").selectOption({ label: "1.1.0 (published)" });
    await owner.getByTestId("compare").getByRole("button", { name: "Compare" }).click();
    await expect(owner.getByTestId("compare").locator('[data-rule="REQ-PROPERTY-BECAME-REQUIRED"]')).toBeVisible();
  });

  let secret = "";
  await test.step("11. a CI token checks a candidate without a person; its secret is shown once", async () => {
    await nav(owner, "Services");
    await owner.getByTestId("service-list").getByRole("link", { name: "orders", exact: true }).click();
    await owner.getByTestId("tokens").getByRole("button", { name: "New token" }).click();
    await dialog(owner).getByLabel(/^Name/).fill("orders pipeline");
    await dialog(owner).getByRole("button", { name: "Create token" }).click();
    secret = await owner.getByLabel("Token secret").inputValue();
    expect(secret).toMatch(/^tm_[A-Za-z0-9_-]{43}$/);

    const gate = (spec: string, label?: string) =>
      request.post(`${API}/api/v1/gate/check?api=orders-api${label ? `&label=${label}` : ""}`, {
        headers: { authorization: `Bearer ${secret}`, "content-type": "application/yaml" },
        data: spec,
      });
    // 1.1.0 is the baseline now; the candidate only adds an operation.
    const additive = await gate(ordersSpec("additive"), "1.2.0");
    expect(additive.status()).toBe(200);
    expect(await additive.json()).toMatchObject({ outcome: "pass", passing: true, base: { label: "1.1.0" } });
    // Removing an operation that checkout calls, through CI this time: not passing.
    const withoutGet = ordersSpec("breaking").replace(/ {4}get:\n {6}operationId: getOrder[\s\S]*?(?= {4}delete:)/, "");
    expect(withoutGet).not.toContain("getOrder");
    const breaking = await gate(withoutGet, "1.2.0");
    expect(await breaking.json()).toMatchObject({ outcome: "fail", passing: false });
    const invalid = await gate("openapi: [", "1.2.0");
    expect(invalid.status()).toBe(422);
    expect(await invalid.json()).toMatchObject({ outcome: "invalid", passing: false });

    await owner.getByRole("button", { name: "I have stored it" }).click();
    await owner.getByTestId("tokens").getByRole("button", { name: "Revoke" }).click();
    await dialog(owner).getByRole("button", { name: "Revoke" }).click();
    await expect(owner.getByTestId("tokens")).toContainText("revoked");
    const after = await gate(ordersSpec("1.0.0"));
    expect(after.status()).toBe(401);
    expect(await after.json()).toMatchObject({ passing: false });
  });

  await test.step("12. a manifest replaces checkout's declared dependencies as a whole", async () => {
    await nav(owner, "Services");
    await owner.getByTestId("service-list").getByRole("link", { name: "checkout", exact: true }).click();
    await owner.getByRole("button", { name: "Edit manifest" }).click();
    await dialog(owner)
      .getByLabel("Manifest JSON")
      .fill(
        JSON.stringify({
          dependencies: [{ api: "orders/orders-api", operations: ["getOrder", "DELETE /orders/{orderId}"] }],
        }),
      );
    await dialog(owner).getByRole("button", { name: "Replace manifest" }).click();
    await expect(owner.getByRole("status")).toContainText("2 dependencies (2 added, 0 removed)");
    await expect(owner.getByTestId("consumes").locator("tbody tr", { hasText: "manifest" })).toHaveCount(2);
    // An unknown operation rejects the whole manifest and says which one.
    await owner.getByRole("button", { name: "Edit manifest" }).click();
    await dialog(owner)
      .getByLabel("Manifest JSON")
      .fill(JSON.stringify({ dependencies: [{ api: "orders/orders-api", operations: ["GET /nope"] }] }));
    await dialog(owner).getByRole("button", { name: "Replace manifest" }).click();
    await expect(dialog(owner).getByRole("alert")).toContainText("GET /nope");
    await dialog(owner).getByRole("button", { name: "Cancel" }).click();
    await expect(owner.getByTestId("consumes").locator("tbody tr", { hasText: "manifest" })).toHaveCount(2);
  });

  await test.step("13. the dependency map and rule catalog", async () => {
    await nav(owner, "Dependency map");
    await expect(owner.getByTestId("dependency-map").locator('g[role="button"]')).toHaveCount(3);
    await owner.getByRole("button", { name: /^checkout: highlight/ }).click();
    await expect(owner.getByRole("button", { name: /^checkout: highlight/ })).toHaveAttribute("aria-pressed", "true");
    await nav(owner, "Rule catalog");
    const rules = await (await request.get(`${API}/api/v1/rules`)).json();
    const items = rules.items as { severity: string }[];
    await expect(owner.getByTestId("rules").locator("li")).toHaveCount(items.length);
    await owner.getByLabel("Severity").selectOption({ label: "Unknown" });
    await expect(owner.getByTestId("rules").locator("li")).toHaveCount(
      items.filter((r) => r.severity === "unknown").length,
    );
  });

  await test.step("14. a viewer added by email can read and run checks, but not change anything", async () => {
    await register(viewer, `Vik Viewer ${RUN}`, viewerEmail);
    await nav(owner, "Members");
    await owner.getByRole("button", { name: "Add member" }).click();
    await dialog(owner).getByLabel("Email").fill(viewerEmail);
    await dialog(owner).getByLabel("Role").selectOption({ label: "Viewer" });
    await dialog(owner).getByRole("button", { name: "Add" }).click();
    await expect(owner.getByTestId("member-list")).toContainText(viewerEmail);

    await signIn(viewer, viewerEmail);
    await expect(viewer.getByTestId("role")).toHaveText("Viewer");
    await expect(viewer.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Audit log" })).toHaveCount(
      0,
    );
    await nav(viewer, "APIs");
    await viewer.getByTestId("api-list").getByRole("link", { name: "orders-api", exact: true }).click();
    await expect(viewer.getByTestId("versions")).toContainText("1.1.0");
    await expect(viewer.getByRole("button", { name: "Upload version" })).toHaveCount(0);
    await expect(viewer.getByRole("button", { name: "Publish" })).toHaveCount(0);
    await nav(viewer, "Services");
    await viewer.getByTestId("service-list").getByRole("link", { name: "orders", exact: true }).click();
    await expect(viewer.getByTestId("read-only")).toBeVisible();
    await expect(viewer.getByTestId("tokens")).toHaveCount(0);
    await nav(viewer, "Run a check");
    await viewer.getByLabel(/OpenAPI document/).fill(ordersSpec("breaking"));
    await viewer.getByRole("button", { name: "Run check" }).click();
    await expect(viewer.getByTestId("gate-result")).toBeVisible();
  });

  await test.step("15. the server refuses what the UI hides: a viewer cannot publish via the API", async () => {
    const session = await viewer.evaluate(
      () => JSON.parse(sessionStorage.getItem("tracemap.session") ?? "{}").token as string,
    );
    const orgs = await (
      await request.get(`${API}/api/v1/orgs`, { headers: { authorization: `Bearer ${session}` } })
    ).json();
    const orgId = orgs.items.find((o: { name: string }) => o.name === org).id;
    const apis = await (
      await request.get(`${API}/api/v1/orgs/${orgId}/apis`, { headers: { authorization: `Bearer ${session}` } })
    ).json();
    const ordersApi = apis.items.find((a: { name: string }) => a.name === "orders-api").id;
    const r = await request.post(`${API}/api/v1/orgs/${orgId}/apis/${ordersApi}/versions`, {
      headers: { authorization: `Bearer ${session}` },
      data: { label: "9.0.0", spec: ordersSpec("1.0.0") },
    });
    expect(r.status()).toBe(403);
  });
});
