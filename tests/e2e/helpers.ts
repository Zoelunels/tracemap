import { type Browser, expect, type Page } from "@playwright/test";

export const API = process.env.E2E_API_URL ?? "http://localhost:8080";
/** Unique per run so the suite can be re-run against the same database. */
export const RUN = Date.now().toString(36);
/** Random per run: the users exist only in the disposable test database. */
export const PASSWORD = `Pw1-${crypto.randomUUID()}`;

export const dialog = (page: Page) => page.locator("dialog[open]");
export const versionRow = (page: Page, label: string) =>
  page.locator(`[data-testid="versions"] tr[data-label="${label}"]`);
export const rowWith = (page: Page, text: string) => page.locator("tbody tr", { hasText: text });

/** A signed-out browser of its own, so several people can use the app at the same time. */
export async function person(browser: Browser) {
  const context = await browser.newContext();
  return context.newPage();
}

export async function register(page: Page, name: string, email: string) {
  await page.goto("/register");
  await page.getByLabel("Name").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(PASSWORD);
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/orgs/);
}

export async function signIn(page: Page, email: string, password = PASSWORD) {
  await page.goto("/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page).toHaveURL(/\/overview/);
}

/** Navigates through the sidebar (as a user would), not by typing the URL. */
export async function nav(page: Page, label: string) {
  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: label, exact: true }).click();
}

/** A small OpenAPI 3.1 document for the orders API. `v` selects the variant used by each step. */
export function ordersSpec(v: "1.0.0" | "breaking" | "additive" | "remote-ref"): string {
  // "additive" is "breaking" (the 1.1.0 baseline) plus one new operation: only non-breaking changes against 1.1.0.
  const required = v === "breaking" || v === "additive" ? ["sku", "quantity", "channel"] : ["sku", "quantity"];
  const extra =
    v === "additive"
      ? `\n  /orders/{id}/notes:\n    get:\n      operationId: listNotes\n      responses:\n        "200":\n          description: Notes`
      : "";
  const money = v === "remote-ref" ? `$ref: "https://example.com/schemas/money.yaml"` : `type: number`;
  return `openapi: 3.1.0
info:
  title: Orders API
  version: "${v}"
paths:
  /orders:
    post:
      operationId: createOrder
      requestBody:
        required: true
        content:
          application/json:
            schema:
              type: object
              required: [${required.join(", ")}]
              properties:
                sku: { type: string }
                quantity: { type: integer }
                channel: { type: string }
      responses:
        "201":
          description: Created
  /orders/{id}:
    parameters:
      - { name: id, in: path, required: true, schema: { type: string } }
    get:
      operationId: getOrder
      responses:
        "200":
          description: The order
          content:
            application/json:
              schema:
                type: object
                properties:
                  id: { type: string }
                  total:
                    ${money}
    delete:
      operationId: cancelOrder
      responses:
        "204":
          description: Cancelled${extra}
`;
}
