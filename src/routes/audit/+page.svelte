<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import Denied from "#lib/components/Denied.svelte";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import Pager from "#lib/components/Pager.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDateTime } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const LIMIT = 50;
  let offset = $state(0);
  let action = $state("");
  const audit = new Resource(() => api.orgs.audit(ctx.id, { limit: LIMIT, offset, action: action || undefined }));
  $effect(() => {
    void offset;
    void action;
    if (ctx.id && ctx.can("audit.read")) void audit.load({ keepData: true });
  });
  const meta = (m: Record<string, unknown>) =>
    Object.entries(m)
      .map(([k, v]) => `${k}: ${typeof v === "string" ? v : JSON.stringify(v)}`)
      .join(" · ");
</script>

<PageHeader title="Audit log" subtitle="Append-only record of every change, publish, override and gate check, by person or CI token." />

<RequireOrg>
  {#if !ctx.can("audit.read")}
    <Denied what="read the audit log" />
  {:else}
    <input class="input mb-3 w-72" placeholder="Filter by action, e.g. version.published" aria-label="Action" bind:value={action} onchange={() => (offset = 0)} />
    {#if audit.error}
      <ErrorBanner error={audit.error} retry={() => audit.load()} />
    {:else if !audit.data}
      <Loading rows={6} />
    {:else if !audit.data.items.length}
      <EmptyState title="No events" />
    {:else}
      <div class="card overflow-x-auto p-0">
        <table class="w-full text-sm" data-testid="audit">
          <thead class="bg-slate-50"><tr><th class="th">When</th><th class="th">Who</th><th class="th">Action</th><th class="th">Details</th></tr></thead>
          <tbody>
            {#each audit.data.items as e (e.id)}
              <tr class="border-t border-slate-100 align-top">
                <td class="td text-xs whitespace-nowrap text-slate-500">{formatDateTime(e.createdAt)}</td>
                <td class="td">{e.actorName}</td>
                <td class="td font-mono text-xs">{e.action}</td>
                <td class="td max-w-xl text-xs break-all text-slate-600">{meta(e.metadata)}</td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
      <Pager {offset} limit={LIMIT} count={audit.data.items.length} total={audit.data.total} onchange={(o) => (offset = o)} />
    {/if}
  {/if}
</RequireOrg>
