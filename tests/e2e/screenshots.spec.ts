import { expect, test } from "@playwright/test";
import { nav, signIn } from "./helpers.ts";

/**
 * Documentation screenshots of the SYNTHETIC demo organization (seeded by `bun run seed` in tracemap-api). Skipped
 * unless E2E_SCREENSHOTS names an output folder. The organization is "Northwind Commerce (synthetic data)" and every
 * page shows the "Synthetic demo data" badge. This run only reads: it uploads, publishes and checks nothing.
 */
const out = process.env.E2E_SCREENSHOTS;
const password = process.env.E2E_DEMO_PASSWORD ?? "";

test.skip(!out || !password, "set E2E_SCREENSHOTS and E2E_DEMO_PASSWORD to capture documentation screenshots");

test("capture the demo organization", async ({ page }) => {
  const shot = async (name: string, fullPage = false) => {
    await page.waitForLoadState("networkidle");
    await page.screenshot({ path: `${out}/${name}.png`, fullPage });
  };
  await page.goto("/login");
  await shot("00-sign-in");
  await signIn(page, "owner@demo.tracemap.example", password);
  await expect(page.getByTestId("demo-badge")).toBeVisible();
  await expect(page.getByTestId("reports")).toBeVisible();
  await shot("01-overview", true);

  await nav(page, "Services");
  await expect(page.getByTestId("service-list")).toContainText("checkout-bff");
  await shot("02-services");
  await page.getByTestId("service-list").getByRole("link", { name: "checkout-bff", exact: true }).click();
  await expect(page.getByTestId("consumes")).toContainText("orders-api");
  await shot("03-service", true);

  await nav(page, "APIs");
  await page.getByTestId("api-list").getByRole("link", { name: "orders-api", exact: true }).click();
  await expect(page.getByTestId("versions")).toContainText("1.2.0");
  await expect(page.getByTestId("consumers")).toContainText("web-app");
  await page.getByTestId("compare").getByRole("button", { name: "Compare" }).click();
  await expect(page.getByTestId("compare").getByTestId("impact")).toBeVisible();
  await shot("04-api-compare", true);

  await nav(page, "Reports");
  await page.locator('[data-testid="reports"] tbody tr', { hasText: "Fail" }).first().getByRole("link").first().click();
  await expect(page.getByTestId("report")).toHaveAttribute("data-outcome", "fail");
  await shot("05-report-fail", true);

  await nav(page, "Dependency map");
  await expect(page.getByTestId("dependency-map")).toBeVisible();
  await page.getByRole("button", { name: /^orders: highlight/ }).click();
  await shot("06-dependency-map");

  await nav(page, "Rule catalog");
  await expect(page.getByTestId("rules").locator("li").first()).toBeVisible();
  await shot("07-rules");

  await nav(page, "Audit log");
  await expect(page.getByTestId("audit")).toBeVisible();
  await shot("08-audit");
});
