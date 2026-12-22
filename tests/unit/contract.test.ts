import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

vi.mock("$app/navigation", () => ({ goto: vi.fn() }));

/** The backend's OpenAPI document, copied byte for byte into docs/openapi.json (CI fails if the copies differ). */
const spec = JSON.parse(readFileSync("docs/openapi.json", "utf8")) as {
  paths: Record<string, Record<string, unknown>>;
};
const documented = Object.entries(spec.paths).flatMap(([path, ops]) =>
  Object.keys(ops).map((method) => ({
    method: method.toUpperCase(),
    re: new RegExp(`^${path.replace(/\{[A-Za-z]+\}/g, "[^/]+")}$`),
  })),
);

describe("API contract", () => {
  it("every request the app makes exists in the backend's OpenAPI document", async () => {
    const seen: { method: string; path: string }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      seen.push({ method: init.method!, path: new URL(url).pathname.replace("/api/v1", "") });
      return new Response("{}", { status: 418 });
    });
    const { api } = await import("../../src/lib/api/index.ts");
    let functions = 0;
    for (const group of Object.values(api)) {
      for (const fn of Object.values(group) as ((...a: any[]) => Promise<unknown>)[]) {
        functions++;
        await fn("x", "x", "x", "x", "x").catch(() => undefined);
      }
    }
    vi.unstubAllGlobals();
    expect(seen).toHaveLength(functions);
    const unknown = seen.filter((s) => !documented.some((d) => d.method === s.method && d.re.test(s.path)));
    expect(unknown).toEqual([]);
  }, 30_000);

  it("covers the endpoints the product relies on", () => {
    const paths = Object.keys(spec.paths);
    for (const p of [
      "/orgs/{org}/apis/{apiId}/check",
      "/orgs/{org}/apis/{apiId}/versions/{versionId}/publish",
      "/orgs/{org}/apis/{apiId}/compare",
      "/orgs/{org}/apis/{apiId}/consumers",
      "/orgs/{org}/services/{serviceId}/manifest",
      "/orgs/{org}/graph",
      "/gate/check",
      "/rules",
    ]) {
      expect(paths).toContain(p);
    }
  });
});
