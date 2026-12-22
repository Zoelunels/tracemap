<script lang="ts">
  import { api, type Severity as Sev } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import Severity from "#lib/components/Severity.svelte";
  import { SEVERITY, SEVERITY_ORDER } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const rules = new Resource(() => api.meta.rules());
  $effect(() => {
    void rules.load();
  });
  let severity = $state<Sev | "">("");
  let q = $state("");
  const shown = $derived(
    (rules.data?.items ?? []).filter(
      (r) => (!severity || r.severity === severity) && (!q || `${r.id} ${r.title} ${r.trigger}`.toLowerCase().includes(q.toLowerCase())),
    ),
  );
</script>

<PageHeader title="Rule catalog" subtitle="Every change TraceMap recognises, with its severity. Each rule has golden test cases in the backend." />

<div class="mb-3 flex flex-wrap gap-2">
  <input class="input w-64" type="search" placeholder="Search rules" aria-label="Search rules" bind:value={q} />
  <select class="input w-auto" aria-label="Severity" bind:value={severity}>
    <option value="">All severities</option>
    {#each SEVERITY_ORDER as s (s)}<option value={s}>{SEVERITY[s].label}</option>{/each}
  </select>
</div>
{#if rules.error}
  <ErrorBanner error={rules.error} retry={() => rules.load()} />
{:else if !rules.data}
  <Loading rows={6} />
{:else}
  <p class="mb-2 text-xs text-slate-500">{shown.length} of {rules.data.items.length} rules.</p>
  <ul class="space-y-2" data-testid="rules">
    {#each shown as r (r.id)}
      <li id={r.id} class="card scroll-mt-20 target:border-brand-500">
        <div class="flex flex-wrap items-center gap-2"><code class="font-semibold">{r.id}</code><Severity value={r.severity} /><span class="text-xs text-slate-500">{r.context}</span></div>
        <p class="mt-1 text-sm font-medium">{r.title}</p>
        <p class="mt-0.5 text-sm text-slate-600">{r.trigger}</p>
        <p class="mt-1 text-xs text-slate-500">Golden cases: {r.cases.join(", ")}</p>
      </li>
    {/each}
  </ul>
{/if}
