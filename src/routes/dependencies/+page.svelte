<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { splitKey } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const deps = new Resource(() => api.dependencies.list(ctx.id));
  $effect(() => {
    if (ctx.id) void deps.load();
  });
  let q = $state("");
  let source = $state("");
  const rows = $derived(
    (deps.data?.items ?? []).filter(
      (d) =>
        (!source || d.source === source) &&
        (!q || `${d.consumerServiceName} ${d.providerServiceName} ${d.apiName} ${d.operationKey ?? ""}`.toLowerCase().includes(q.toLowerCase())),
    ),
  );
</script>

<PageHeader title="Dependencies" subtitle="Who calls what. Declare them on the consumer's service page, by hand or with a manifest." />

<RequireOrg>
  <div class="mb-3 flex flex-wrap gap-2">
    <input class="input w-64" type="search" placeholder="Filter by service, API or operation" aria-label="Filter dependencies" bind:value={q} />
    <select class="input w-auto" aria-label="Source" bind:value={source}><option value="">All sources</option><option value="manual">Manual</option><option value="manifest">Manifest</option></select>
  </div>
  {#if deps.error}
    <ErrorBanner error={deps.error} retry={() => deps.load()} />
  {:else if !deps.data}
    <Loading rows={5} />
  {:else if !deps.data.items.length}
    <EmptyState title="No dependencies declared" text="Without them TraceMap cannot say who a change affects. Open a consumer service and declare what it calls." />
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full text-sm" data-testid="dependency-list">
        <thead class="bg-slate-50"><tr><th class="th">Consumer</th><th class="th">calls</th><th class="th">Provider API</th><th class="th">Operation</th><th class="th">Source</th></tr></thead>
        <tbody>
          {#each rows as d (d.id)}
            {@const k = splitKey(d.operationKey)}
            <tr class="border-t border-slate-100">
              <td class="td"><a class="font-mono text-brand-700 hover:underline" href="/services/{d.consumerServiceId}">{d.consumerServiceName}</a></td>
              <td class="td text-slate-400" aria-hidden="true">→</td>
              <td class="td"><a class="font-mono hover:underline" href="/apis/{d.apiId}">{d.providerServiceName}/{d.apiName}</a></td>
              <td class="td font-mono text-xs">{k.method} {k.path}</td>
              <td class="td text-xs">{d.source}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <p class="mt-2 text-xs text-slate-500">{rows.length} of {deps.data.items.length} shown.</p>
  {/if}
</RequireOrg>
