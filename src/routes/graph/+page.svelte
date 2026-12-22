<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import DependencyMap from "#lib/components/DependencyMap.svelte";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const graph = new Resource(() => api.orgs.graph(ctx.id));
  $effect(() => {
    if (ctx.id) void graph.load();
  });
  let focus = $state("");
  const name = (id: string) => graph.data?.services.find((s) => s.id === id)?.name ?? id;
</script>

<PageHeader title="Dependency map" subtitle="Providers on the right, the services that call them to the left. Cycles are shown, not hidden." />

<RequireOrg>
  {#if graph.error}
    <ErrorBanner error={graph.error} retry={() => graph.load()} />
  {:else if !graph.data}
    <Loading rows={4} />
  {:else if !graph.data.services.length}
    <EmptyState title="Nothing to map yet" text="Add services and declare their dependencies." />
  {:else}
    <div class="card"><DependencyMap graph={graph.data} bind:focus /></div>
    <!-- The same information as text, for screen readers and for checking the drawing. -->
    <details class="mt-4 card" open={false}>
      <summary class="cursor-pointer text-sm font-medium">Edges as a table ({graph.data.edges.length})</summary>
      <table class="mt-2 w-full text-sm" data-testid="graph-table">
        <thead><tr><th class="th">Consumer</th><th class="th">Provider</th><th class="th">API</th><th class="th">Declared</th></tr></thead>
        <tbody>
          {#each graph.data.edges as e, i (i)}
            <tr class="border-t border-slate-100"><td class="td font-mono">{name(e.consumerServiceId)}</td><td class="td font-mono">{name(e.providerServiceId)}</td>
              <td class="td font-mono">{graph.data.apis.find((a) => a.id === e.apiId)?.name}</td><td class="td text-xs">{e.wholeApi ? "whole API" : `${e.dependencies} operation(s)`} · {e.sources.join(", ")}</td></tr>
          {/each}
        </tbody>
      </table>
    </details>
  {/if}
</RequireOrg>
