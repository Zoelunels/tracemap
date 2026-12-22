<script lang="ts">
  import { page } from "$app/state";
  import { api } from "#lib/api/index.ts";
  import ChangeList from "#lib/components/ChangeList.svelte";
  import Counts from "#lib/components/Counts.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import ImpactPanel from "#lib/components/ImpactPanel.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Outcome from "#lib/components/Outcome.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDateTime, shortHash } from "#lib/format.ts";
  import { OUTCOME } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const id = $derived(page.params.id ?? "");
  const report = new Resource(() => api.orgs.report(ctx.id, id));
  $effect(() => {
    void id;
    if (ctx.id) void report.load();
  });
</script>

<RequireOrg>
  {#if report.error}
    <PageHeader title="Report" />
    <ErrorBanner error={report.error} retry={() => report.load()} />
  {:else if !report.data}
    <Loading rows={5} />
  {:else}
    {@const r = report.data}
    <PageHeader title="{r.kind === 'check' ? 'Gate check' : 'Publish'} · {r.apiName}" subtitle={formatDateTime(r.createdAt)} />
    <div class="space-y-5" data-testid="report" data-outcome={r.outcome}>
      <section class="card">
        <div class="flex flex-wrap items-center gap-3"><Outcome value={r.outcome} /><p class="text-sm">{r.reason}</p></div>
        <p class="mt-1 text-xs text-slate-500">{OUTCOME[r.outcome].help}</p>
        <dl class="mt-3 grid gap-2 text-xs text-slate-600 sm:grid-cols-4">
          <div><dt class="font-medium text-slate-500">API</dt><dd><a class="font-mono text-brand-700 hover:underline" href="/apis/{r.apiId}">{r.serviceName}/{r.apiName}</a></dd></div>
          <div><dt class="font-medium text-slate-500">Base</dt><dd class="font-mono">{r.baseLabel ?? "none"}</dd></div>
          <div><dt class="font-medium text-slate-500">Head</dt><dd class="font-mono">{r.headLabel ?? r.candidateLabel ?? "unlabelled candidate"}{r.candidateHash ? ` · ${shortHash(r.candidateHash)}` : ""}</dd></div>
          <div><dt class="font-medium text-slate-500">By</dt><dd>{r.createdByTokenName ? `CI token "${r.createdByTokenName}"` : (r.createdByName ?? "")}</dd></div>
        </dl>
        {#if !r.complete}<p class="mt-3 rounded-lg bg-violet-50 p-2 text-sm text-violet-900">The analysis was incomplete; this report cannot count as passing.</p>{/if}
      </section>
      {#if Object.keys(r.counts).length}<Counts counts={r.counts} />{/if}
      <section><h2 class="mb-2 text-base font-semibold">Changes</h2><ChangeList changes={r.changes} emptyText={r.baseLabel ? "No semantic changes." : "First version: nothing to compare with."} /></section>
      <ImpactPanel impact={r.impact} />
    </div>
  {/if}
</RequireOrg>
