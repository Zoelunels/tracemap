<script lang="ts">
  import type { CheckResult } from "#lib/api/schemas.ts";
  import { OUTCOME } from "#lib/labels.ts";
  import ChangeList from "./ChangeList.svelte";
  import Counts from "./Counts.svelte";
  import ImpactPanel from "./ImpactPanel.svelte";
  import Outcome from "./Outcome.svelte";

  let { result }: { result: CheckResult } = $props();
</script>

<div class="space-y-5" data-testid="gate-result" data-outcome={result.outcome}>
  <section class="card {result.passing ? 'border-emerald-300' : 'border-red-300'}" aria-live="polite">
    <div class="flex flex-wrap items-center gap-3">
      <Outcome value={result.outcome} />
      <span class="text-sm font-semibold {result.passing ? 'text-emerald-800' : 'text-red-800'}" data-testid="passing">{result.passing ? "Passing" : "Not passing"}</span>
      <a class="ml-auto text-sm text-brand-700 hover:underline" href="/reports/{result.reportId}">Stored report</a>
    </div>
    <p class="mt-2 text-sm">{result.reason}</p>
    <p class="mt-1 text-xs text-slate-500">{OUTCOME[result.outcome].help}</p>
    <dl class="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-3">
      <div><dt class="font-medium text-slate-500">API</dt><dd class="font-mono">{result.api.service}/{result.api.name}</dd></div>
      <div><dt class="font-medium text-slate-500">Compared with</dt><dd class="font-mono">{result.base?.label ?? "no published baseline"}</dd></div>
      <div><dt class="font-medium text-slate-500">Candidate</dt><dd class="font-mono">{result.candidate.label ?? "unlabelled"} · {result.candidate.hash.slice(0, 12)}</dd></div>
    </dl>
    {#if result.error}
      <p class="mt-3 rounded-lg bg-orange-50 p-2 text-sm text-orange-900" data-testid="gate-error"><code>{result.error.code}</code>{result.error.pointer ? ` at ${result.error.pointer}` : ""}: {result.error.message}</p>
    {/if}
    {#if !result.complete && !result.error}
      <p class="mt-3 rounded-lg bg-violet-50 p-2 text-sm text-violet-900">The analysis did not finish, so this result cannot pass.</p>
    {/if}
  </section>
  {#if result.counts}<Counts counts={result.counts} />{/if}
  {#if result.blocking.length}
    <section><h2 class="mb-2 text-base font-semibold">Blocking ({result.blocking.length})</h2><ChangeList changes={result.blocking} /></section>
  {/if}
  {#if result.changes.length > result.blocking.length}
    <section><h2 class="mb-2 text-base font-semibold">All changes ({result.changes.length})</h2><ChangeList changes={result.changes} /></section>
  {/if}
  {#if result.impact}<ImpactPanel impact={result.impact} />{/if}
</div>
