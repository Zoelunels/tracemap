<script lang="ts">
  import { fieldErrors } from "#lib/api/client.ts";
  import { api, type Member } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const teams = new Resource(() => api.teams.list(ctx.id));
  const members = new Resource(() => api.members.list(ctx.id));
  $effect(() => {
    if (!ctx.id) return;
    void teams.load();
    void members.load();
  });
  const reload = () => Promise.all([teams.load({ keepData: true }), members.load({ keepData: true }), ctx.refresh()]);
  const inTeam = (m: Member, team: string) => m.teams.includes(team);

  let open = $state(false);
  let name = $state("");
  let description = $state("");
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  async function create(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      await api.teams.create(ctx.id, { name, description: description || undefined });
      open = false;
      await reload();
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  async function toggle(teamId: string, teamName: string, m: Member) {
    error = null;
    try {
      if (inTeam(m, teamName)) await api.teams.removeMember(ctx.id, teamId, m.userId);
      else await api.teams.addMember(ctx.id, teamId, m.userId);
      await reload();
    } catch (err) {
      error = err;
    }
  }
</script>

<PageHeader title="Teams" subtitle="Teams own services. A maintainer can change only the services of their own teams.">
  {#snippet actions()}
    {#if ctx.can("teams.manage")}<button class="btn-primary" onclick={() => { name = ""; description = ""; error = null; open = true; }}>New team</button>{/if}
  {/snippet}
</PageHeader>

<RequireOrg>
  {#if error && !open}<div class="mb-4"><ErrorBanner {error} /></div>{/if}
  {#if teams.error}
    <ErrorBanner error={teams.error} retry={() => teams.load()} />
  {:else if !teams.data}
    <Loading rows={3} />
  {:else if !teams.data.items.length}
    <EmptyState title="No teams yet" text="Create a team before registering services: every service has an owning team." />
  {:else}
    <div class="grid gap-4 md:grid-cols-2 xl:grid-cols-3" data-testid="team-list">
      {#each teams.data.items as t (t.id)}
        <section class="card">
          <h2 class="font-mono font-semibold">{t.name}</h2>
          {#if t.description}<p class="text-sm text-slate-600">{t.description}</p>{/if}
          <p class="mt-1 text-xs text-slate-500">{t.services} services · {t.members} members</p>
          {#if members.data}
            <ul class="mt-3 space-y-1 text-sm">
              {#each members.data.items.filter((m) => ctx.can("teams.manage") || inTeam(m, t.name)) as m (m.userId)}
                <li class="flex items-center justify-between gap-2">
                  <span>{m.name} <span class="text-xs text-slate-500">{m.role}</span></span>
                  {#if ctx.can("teams.manage")}
                    <label class="flex items-center gap-1 text-xs"><input type="checkbox" checked={inTeam(m, t.name)} onchange={() => toggle(t.id, t.name, m)} aria-label="{m.name} in {t.name}" /> member</label>
                  {/if}
                </li>
              {/each}
            </ul>
          {/if}
        </section>
      {/each}
    </div>
  {/if}
</RequireOrg>

<Modal bind:open title="New team">
  <form id="new-team" class="space-y-3" onsubmit={create}>
    {#if error && !Object.keys(fields).length}<ErrorBanner {error} />{/if}
    <Field label="Name" error={fields.name} hint="Lowercase letters, digits and dashes"><input class="input font-mono" required bind:value={name} /></Field>
    <Field label="Description" error={fields.description}><input class="input" maxlength="500" bind:value={description} /></Field>
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (open = false)}>Cancel</button>
    <button class="btn-primary" form="new-team" disabled={busy}>{busy ? "Creating…" : "Create team"}</button>
  {/snippet}
</Modal>
