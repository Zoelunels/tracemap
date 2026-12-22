import { api } from "./api/index.ts";
import type { OrgDetail, OrgSummary } from "./api/schemas.ts";
import { can, canWriteTeam, type Permission } from "./permissions.ts";

const PREFS = "tracemap.prefs";

function readPrefs(): { orgId?: string } {
  try {
    return JSON.parse(localStorage.getItem(PREFS) ?? "{}") as { orgId?: string };
  } catch {
    return {};
  }
}

/** Picks the remembered id if it still exists, otherwise the first available one. */
export function pick<T>(items: T[], id: string | undefined, idOf: (t: T) => string): T | null {
  return items.find((i) => idOf(i) === id) ?? items[0] ?? null;
}

/**
 * The current organization. Only its id is remembered (localStorage, no secrets); everything else comes from the API.
 * Permissions only decide which controls are shown, never what is allowed: the API checks every request.
 */
class AppContext {
  list = $state<OrgSummary[]>([]);
  org = $state<OrgDetail | null>(null);
  loading = $state(false);
  error = $state<unknown>(null);
  loaded = $state(false);

  readonly id = $derived(this.org?.id ?? "");
  readonly role = $derived(this.org?.role ?? null);

  can(p: Permission) {
    return can(this.org, p);
  }
  /** Whether the caller may change a service owned by this team (owners/admins: any; maintainers: their teams). */
  canWriteTeam(teamId: string) {
    return canWriteTeam(this.org, teamId);
  }

  async load(preferId?: string) {
    this.loading = true;
    this.error = null;
    try {
      this.list = (await api.orgs.list()).items;
      const chosen = pick(this.list, preferId ?? readPrefs().orgId, (o) => o.id);
      this.org = chosen ? await api.orgs.get(chosen.id) : null;
      this.save();
      this.loaded = true;
    } catch (err) {
      this.error = err;
    } finally {
      this.loading = false;
    }
  }

  /** Re-reads the current organization (counts, own teams) after a change. */
  async refresh() {
    if (!this.org) return;
    try {
      this.org = await api.orgs.get(this.org.id);
    } catch {
      /* the page that made the change shows its own error */
    }
  }

  async select(id: string) {
    await this.load(id);
  }

  save() {
    try {
      localStorage.setItem(PREFS, JSON.stringify({ orgId: this.org?.id }));
    } catch {
      /* storage unavailable: the preference is optional */
    }
  }

  reset() {
    this.list = [];
    this.org = null;
    this.loaded = false;
    this.error = null;
  }
}

export const ctx = new AppContext();
