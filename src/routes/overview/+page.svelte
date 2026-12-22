<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Kpi from "#lib/components/Kpi.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import ReportsTable from "#lib/components/ReportsTable.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const reports = new Resource(() => api.orgs.reports(ctx.id, { limit: 10 }));
  $effect(() => {
    if (ctx.id) void reports.load();
  });
  const notPassing = $derived(reports.data?.items.filter((r) => ["fail", "inconclusive", "invalid"].includes(r.outcome)).length ?? 0);
</script>

<PageHeader title="Overview" subtitle="Your services' API contracts, who depends on them, and the latest compatibility results." />

<RequireOrg>
  {#if ctx.org}
    <div class="mb-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <Kpi label="Services" value={ctx.org.counts.services} />
      <Kpi label="APIs" value={ctx.org.counts.apis} />
      <Kpi label="Dependencies" value={ctx.org.counts.dependencies} hint="Declared by hand or by manifest" />
      <Kpi label="Not passing" value={notPassing} hint="Among the last 10 reports" tone={notPassing ? "bad" : ""} />
    </div>
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <h2 class="text-base font-semibold">Recent reports</h2>
      <div class="flex gap-2">
        {#if ctx.can("gate.run")}<a class="btn-primary" href="/check">Run a check</a>{/if}
        <a class="btn-secondary" href="/reports">All reports</a>
      </div>
    </div>
    {#if reports.error}
      <ErrorBanner error={reports.error} retry={() => reports.load()} />
    {:else if !reports.data}
      <Loading rows={4} />
    {:else if !reports.data.items.length}
      <EmptyState title="No reports yet" text="Publishing a version or running a gate check stores a report here.">
        <a class="btn-secondary" href="/services">Add a service</a>
      </EmptyState>
    {:else}
      <ReportsTable items={reports.data.items} />
    {/if}
  {/if}
</RequireOrg>
