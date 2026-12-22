import type { Outcome, Severity, VersionStatus } from "./api/schemas.ts";

/** Every status shows a word (and an icon), never color alone. */
export interface Look {
  label: string;
  icon: string;
  style: string;
}

export const OUTCOME: Record<Outcome, Look & { help: string }> = {
  pass: {
    label: "Pass",
    icon: "✓",
    style: "bg-emerald-100 text-emerald-800",
    help: "No breaking or potentially breaking change.",
  },
  warn: {
    label: "Warn",
    icon: "!",
    style: "bg-amber-100 text-amber-900",
    help: "Passing, but review: potentially breaking changes, or breaking changes allowed by a major bump or policy.",
  },
  fail: {
    label: "Fail",
    icon: "✕",
    style: "bg-red-100 text-red-800",
    help: "A confirmed breaking change. Not passing.",
  },
  inconclusive: {
    label: "Inconclusive",
    icon: "?",
    style: "bg-violet-100 text-violet-800",
    help: "A changed part could not be judged, or the analysis did not finish. Not passing.",
  },
  invalid: {
    label: "Invalid",
    icon: "⚠",
    style: "bg-orange-100 text-orange-900",
    help: "The candidate could not be analysed: unparsable, not OpenAPI 3, a limit exceeded or a remote reference.",
  },
  error: { label: "Error", icon: "⚠", style: "bg-slate-200 text-slate-800", help: "The request failed. Not passing." },
  published: {
    label: "Published",
    icon: "●",
    style: "bg-emerald-100 text-emerald-800",
    help: "Published without override.",
  },
  published_override: {
    label: "Published with override",
    icon: "●",
    style: "bg-amber-100 text-amber-900",
    help: "Published over breaking changes with an audited reason.",
  },
};

export const SEVERITY: Record<Severity, Look> = {
  breaking: { label: "Breaking", icon: "✕", style: "bg-red-100 text-red-800" },
  potentially_breaking: { label: "Potentially breaking", icon: "!", style: "bg-amber-100 text-amber-900" },
  non_breaking: { label: "Non-breaking", icon: "·", style: "bg-slate-100 text-slate-700" },
  unknown: { label: "Unknown", icon: "?", style: "bg-violet-100 text-violet-800" },
};
export const SEVERITY_ORDER: Severity[] = ["breaking", "unknown", "potentially_breaking", "non_breaking"];

export const VERSION_STATUS: Record<VersionStatus, Look> = {
  draft: { label: "Draft", icon: "○", style: "bg-slate-100 text-slate-700" },
  published: { label: "Published", icon: "●", style: "bg-emerald-100 text-emerald-800" },
  deprecated: { label: "Deprecated", icon: "◐", style: "bg-amber-100 text-amber-900" },
  retired: { label: "Retired", icon: "✕", style: "bg-slate-200 text-slate-800" },
};

export const POLICY_LABEL = {
  any_breaking: "Fail on any breaking change",
  consumers_only: "Fail only when a consumer is affected",
} as const;

export const DEMO_NOTE =
  "This organization holds synthetic demo data: fictional services, teams and people. Nothing here describes a real system.";
