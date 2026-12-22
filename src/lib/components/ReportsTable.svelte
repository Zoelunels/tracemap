<script lang="ts">
  import type { ReportSummary } from "#lib/api/schemas.ts";
  import { formatDateTime } from "#lib/format.ts";
  import Outcome from "./Outcome.svelte";

  let { items, showApi = true }: { items: ReportSummary[]; showApi?: boolean } = $props();
  const total = (c: ReportSummary["counts"]) => (c.breaking ?? 0) + (c.unknown ?? 0);
</script>

<div class="card overflow-x-auto p-0">
  <table class="w-full text-sm" data-testid="reports">
    <thead class="bg-slate-50"><tr>
      <th class="th">Outcome</th>{#if showApi}<th class="th">API</th>{/if}<th class="th">Kind</th><th class="th">Versions</th><th class="th">Blocking</th><th class="th">By</th><th class="th">When</th>
    </tr></thead>
    <tbody>
      {#each items as r (r.id)}
        <tr class="border-t border-slate-100 hover:bg-slate-50">
          <td class="td"><a href="/reports/{r.id}" class="block" aria-label="Open report: {r.reason}"><Outcome value={r.outcome} /></a></td>
          {#if showApi}<td class="td"><a class="font-mono text-brand-700 hover:underline" href="/apis/{r.apiId}">{r.apiName}</a><span class="block text-xs text-slate-500">{r.serviceName}</span></td>{/if}
          <td class="td capitalize">{r.kind}</td>
          <td class="td font-mono text-xs">{r.baseLabel ?? "—"} → {r.headLabel ?? r.candidateLabel ?? "candidate"}</td>
          <td class="td num">{r.complete ? total(r.counts) : "incomplete"}</td>
          <td class="td text-xs">{r.createdByTokenName ? `token: ${r.createdByTokenName}` : (r.createdByName ?? "")}</td>
          <td class="td text-xs whitespace-nowrap text-slate-500">{formatDateTime(r.createdAt)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>
