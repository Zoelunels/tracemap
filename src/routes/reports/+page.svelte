<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import Pager from "#lib/components/Pager.svelte";
  import ReportsTable from "#lib/components/ReportsTable.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const LIMIT = 25;
  let offset = $state(0);
  const reports = new Resource(() => api.orgs.reports(ctx.id, { limit: LIMIT, offset }));
  $effect(() => {
    void offset;
    if (ctx.id) void reports.load({ keepData: true });
  });
</script>

<PageHeader title="Reports" subtitle="Every gate check and publish, newest first. Reports are stored as they were and never changed." />

<RequireOrg>
  {#if reports.error}
    <ErrorBanner error={reports.error} retry={() => reports.load()} />
  {:else if !reports.data}
    <Loading rows={6} />
  {:else if !reports.data.items.length}
    <EmptyState title="No reports yet" text="Publish a version or run a check to create one." />
  {:else}
    <ReportsTable items={reports.data.items} />
    <Pager {offset} limit={LIMIT} count={reports.data.items.length} total={reports.data.total} onchange={(o) => (offset = o)} />
  {/if}
</RequireOrg>
