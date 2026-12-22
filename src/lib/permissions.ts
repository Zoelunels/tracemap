import type { OrgDetail, Role } from "./api/schemas.ts";

/** Organization-level actions, exactly as the API reports them in `permissions` on GET /orgs/{org}. */
export type Permission =
  | "org.read"
  | "members.manage"
  | "teams.manage"
  | "service.create"
  | "service.write"
  | "version.override"
  | "audit.read"
  | "gate.run";

/** Whether to show a control. Convenience only: the API checks every request (403/404) whatever is shown. */
export function can(org: Pick<OrgDetail, "permissions"> | null | undefined, p: Permission): boolean {
  return !!org && org.permissions.includes(p);
}

/** Owners and admins change any service; maintainers only those owned by one of their teams. */
export function canWriteTeam(org: Pick<OrgDetail, "role" | "teamIds"> | null | undefined, teamId: string): boolean {
  if (!org) return false;
  if (org.role === "owner" || org.role === "admin") return true;
  return org.role === "maintainer" && org.teamIds.includes(teamId);
}

export const ROLE_LABEL: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  maintainer: "Maintainer",
  viewer: "Viewer",
};
export const ROLE_HELP: Record<Role, string> = {
  owner: "Everything, including granting ownership.",
  admin: "Members and teams, every service and API, publishing over breaking changes with a reason, the audit log.",
  maintainer: "Services, APIs, versions, dependencies and CI tokens of their own teams. Runs the gate.",
  viewer: "Reads the catalog, reports and dependency map. Runs the gate on a candidate spec.",
};
