import type { z } from "zod";
import { API_URL } from "../config";
import { ApiErrorBody } from "./schemas";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly details?: unknown,
    readonly requestId?: string,
  ) {
    super(message);
  }
}

export interface ClientOptions {
  baseUrl?: string;
  getToken: () => string | null;
  onUnauthenticated?: () => void;
  fetch?: typeof fetch;
}

export interface RequestOptions<T extends z.ZodType> {
  body?: unknown;
  schema?: T;
  signal?: AbortSignal;
  headers?: Record<string, string>;
  /** Non-2xx statuses whose body is a result to parse, not an error (the gate answers 422 for invalid input). */
  resultStatuses?: number[];
}

const NETWORK_MESSAGE = "Cannot reach the TraceMap API. Check that it is running and try again.";

/**
 * Typed client for the TraceMap API. JSON responses are validated with zod, so a contract change in the API surfaces
 * as a clear error instead of a broken screen. API errors become ApiError with the server's code, details and request
 * id.
 */
export function createClient(opts: ClientOptions) {
  const base = opts.baseUrl ?? API_URL;
  const doFetch = opts.fetch ?? ((...a: Parameters<typeof fetch>) => fetch(...a));

  async function send(method: string, path: string, o: RequestOptions<z.ZodType>, accept: string): Promise<Response> {
    const headers: Record<string, string> = { accept, ...o.headers };
    const token = opts.getToken();
    if (token) headers.authorization = `Bearer ${token}`;
    let body: BodyInit | undefined;
    if (o.body !== undefined) {
      headers["content-type"] = "application/json";
      body = JSON.stringify(o.body);
    }
    let res: Response;
    try {
      res = await doFetch(`${base}/api/v1${path}`, { method, headers, body, signal: o.signal });
    } catch (err) {
      if ((err as Error).name === "AbortError") throw err;
      throw new ApiError(0, "NETWORK", NETWORK_MESSAGE);
    }
    if (!res.ok && !o.resultStatuses?.includes(res.status)) {
      if (res.status === 401) opts.onUnauthenticated?.();
      const text = await res.text().catch(() => "");
      const parsed = ApiErrorBody.safeParse(text ? safeJson(text) : null);
      if (parsed.success) {
        const e = parsed.data.error;
        throw new ApiError(res.status, e.code, e.message, e.details, e.requestId);
      }
      throw new ApiError(res.status, "HTTP_ERROR", `Request failed (${res.status})`);
    }
    return res;
  }

  async function request<T extends z.ZodType>(
    method: string,
    path: string,
    o: RequestOptions<T> = {},
  ): Promise<z.infer<T>> {
    const res = await send(method, path, o, "application/json");
    const text = await res.text();
    const json: unknown = text ? safeJson(text) : null;
    if (!o.schema) return json as z.infer<T>;
    const parsed = o.schema.safeParse(json);
    if (!parsed.success) {
      console.error("Unexpected API response", path, parsed.error.issues);
      throw new ApiError(res.status, "CONTRACT", "The server sent a response this app does not understand.");
    }
    return parsed.data;
  }

  return {
    get: <T extends z.ZodType>(path: string, schema?: T, signal?: AbortSignal) =>
      request("GET", path, { schema, signal }),
    post: <T extends z.ZodType>(path: string, body?: unknown, schema?: T, headers?: Record<string, string>) =>
      request("POST", path, { body: body ?? {}, schema, headers }),
    /** POST whose listed non-2xx statuses still carry a result body. */
    postResult: <T extends z.ZodType>(path: string, body: unknown, schema: T, resultStatuses: number[]) =>
      request("POST", path, { body, schema, resultStatuses }),
    /** A plain-text body (the stored OpenAPI document). */
    text: async (path: string) => (await send("GET", path, {}, "text/plain")).text(),
    put: <T extends z.ZodType>(path: string, body: unknown, schema?: T) => request("PUT", path, { body, schema }),
    patch: <T extends z.ZodType>(path: string, body: unknown, schema?: T) => request("PATCH", path, { body, schema }),
    del: <T extends z.ZodType>(path: string, schema?: T) => request("DELETE", path, { schema }),
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

/** Field-level messages from a VALIDATION_ERROR, keyed by path. */
export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiError) || !Array.isArray(err.details)) return {};
  const out: Record<string, string> = {};
  for (const d of err.details as { path?: string; message?: string }[]) {
    if (d?.path !== undefined && d.message) out[d.path] ??= d.message;
  }
  return out;
}

/** Plain-language messages for the error codes a person can act on. Everything else shows the server's message. */
const FRIENDLY: Record<string, string> = {
  OVERRIDE_REQUIRED:
    "This version has breaking or unanalysable changes without a major version bump. An owner or admin can publish it with an override reason.",
  INVALID_TRANSITION: "That change is not possible from the current status.",
  NAME_TAKEN: "That name is already used here.",
  FORBIDDEN: "Your role does not allow this. Maintainers can change only their own teams' services.",
  RATE_LIMITED: "Too many requests. Wait a moment and try again.",
  PAYLOAD_TOO_LARGE: "The document is too large (the limit is 2 MiB).",
};

export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) {
    const fields = Object.values(fieldErrors(err));
    const base = FRIENDLY[err.code] ?? err.message;
    if (fields.length) return `${base}: ${fields.slice(0, 3).join("; ")}`;
    const d = err.details as
      | {
          code?: string;
          pointer?: string;
          unknown?: string[];
          problems?: { api: string; error: string; unknown?: string[] }[];
        }
      | undefined;
    // A rejected specification names the limit or parse rule it broke, and where.
    if (err.code === "INVALID_SPEC" && d?.code) return `${base} (${d.code}${d.pointer ? ` at ${d.pointer}` : ""})`;
    if (d?.unknown?.length) return `${base}: ${d.unknown.join(", ")}`;
    if (d?.problems?.length) {
      const list = d.problems.map(
        (p) => `${p.api}: ${p.error}${p.unknown?.length ? ` (${p.unknown.join(", ")})` : ""}`,
      );
      return `${base}: ${list.join("; ")}`;
    }
    return base;
  }
  return (err as Error)?.message ?? "Something went wrong";
}

export const isCode = (err: unknown, code: string) => err instanceof ApiError && err.code === code;
