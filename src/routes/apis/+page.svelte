<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { POLICY_LABEL } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const apis = new Resource(() => api.apis.list(ctx.id));
  $effect(() => {
    if (ctx.id) void apis.load();
  });
</script>

<PageHeader title="APIs" subtitle="Every API with its latest published version. Add an API from its service's page." />

<RequireOrg>
  {#if apis.error}
    <ErrorBanner error={apis.error} retry={() => apis.load()} />
  {:else if !apis.data}
    <Loading rows={4} />
  {:else if !apis.data.items.length}
    <EmptyState title="No APIs yet" text="Open a service and add an API to start tracking its contract."><a class="btn-secondary" href="/services">Services</a></EmptyState>
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full text-sm" data-testid="api-list">
        <thead class="bg-slate-50"><tr><th class="th">API</th><th class="th">Service</th><th class="th">Latest</th><th class="th">Consumers</th><th class="th">Gate policy</th></tr></thead>
        <tbody>
          {#each apis.data.items as a (a.id)}
            <tr class="border-t border-slate-100 hover:bg-slate-50">
              <td class="td"><a class="font-mono font-medium text-brand-700 hover:underline" href="/apis/{a.id}">{a.name}</a></td>
              <td class="td"><a class="font-mono hover:underline" href="/services/{a.serviceId}">{a.serviceName}</a></td>
              <td class="td font-mono">{a.latest ?? "none published"}</td>
              <td class="td num">{a.consumers}</td>
              <td class="td text-xs">{POLICY_LABEL[a.gatePolicy]}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</RequireOrg>
