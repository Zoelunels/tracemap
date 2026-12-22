const M = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n: number) => String(n).padStart(2, "0");

/** "15 Mar 2027, 10:00 UTC". Times are shown in UTC so a report reads the same for everyone, CI logs included. */
export function formatDateTime(ts: string | null | undefined): string {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return `${d.getUTCDate()} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()}, ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

export function formatDate(ts: string | null | undefined): string {
  if (!ts) return "";
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return ts;
  return `${d.getUTCDate()} ${M[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

/** First characters of a SHA-256, enough to tell documents apart at a glance. */
export const shortHash = (h: string | null | undefined) => (h ? h.slice(0, 12) : "");

/** `GET /orders/{}` → method and shape, for display. */
export function splitKey(key: string | null): { method: string; path: string } {
  if (!key) return { method: "", path: "(whole API)" };
  const i = key.indexOf(" ");
  return { method: key.slice(0, i), path: key.slice(i + 1) };
}

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** A value from a change's before/after, compact. */
export function show(v: unknown): string {
  if (v === undefined) return "";
  if (typeof v === "string") return v;
  return JSON.stringify(v);
}
