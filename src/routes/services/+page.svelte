<script lang="ts">
  import { goto } from "$app/navigation";
  import { fieldErrors } from "#lib/api/client.ts";
  import { api, type Team } from "#lib/api/index.ts";
  import EmptyState from "#lib/components/EmptyState.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const services = new Resource(() => api.services.list(ctx.id));
  $effect(() => {
    if (ctx.id) void services.load();
  });

  let teams = $state<Team[]>([]);
  // Teams a maintainer may create a service for: only their own. Owners and admins: any.
  const ownTeams = $derived(teams.filter((t) => ctx.canWriteTeam(t.id)));
  let open = $state(false);
  let name = $state("");
  let teamId = $state("");
  let description = $state("");
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  async function openCreate() {
    name = "";
    description = "";
    error = null;
    open = true;
    teams = (await api.teams.list(ctx.id).catch(() => ({ items: [] }))).items;
    teamId = ownTeams[0]?.id ?? "";
  }
  async function create(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      const s = await api.services.create(ctx.id, { name, teamId, description: description || undefined });
      open = false;
      await ctx.refresh();
      await goto(`/services/${s.id}`);
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<PageHeader title="Services" subtitle="Each service is owned by a team, provides APIs and consumes other services' APIs.">
  {#snippet actions()}
    {#if ctx.can("service.create")}<button class="btn-primary" onclick={openCreate}>New service</button>{/if}
  {/snippet}
</PageHeader>

<RequireOrg>
  {#if services.error}
    <ErrorBanner error={services.error} retry={() => services.load()} />
  {:else if !services.data}
    <Loading rows={4} />
  {:else if !services.data.items.length}
    <EmptyState title="No services yet" text="Register a service, give it an API, then upload its OpenAPI document." />
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full text-sm" data-testid="service-list">
        <thead class="bg-slate-50"><tr><th class="th">Service</th><th class="th">Team</th><th class="th">APIs</th><th class="th">Consumes</th><th class="th">Consumed by</th></tr></thead>
        <tbody>
          {#each services.data.items as s (s.id)}
            <tr class="border-t border-slate-100 hover:bg-slate-50">
              <td class="td"><a class="font-mono font-medium text-brand-700 hover:underline" href="/services/{s.id}">{s.name}</a>{#if s.description}<span class="block text-xs text-slate-500">{s.description}</span>{/if}</td>
              <td class="td">{s.teamName}</td>
              <td class="td num">{s.apis}</td>
              <td class="td num">{s.consumes}</td>
              <td class="td num">{s.consumers}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
  {/if}
</RequireOrg>

<Modal bind:open title="New service">
  <form id="new-service" class="space-y-3" onsubmit={create}>
    {#if error && !Object.keys(fields).length}<ErrorBanner {error} />{/if}
    <Field label="Name" error={fields.name} hint="Lowercase letters, digits and dashes, e.g. orders"><input class="input font-mono" required bind:value={name} /></Field>
    <Field label="Owning team" error={fields.teamId}>
      <select class="input" required bind:value={teamId}>
        {#each ownTeams as t (t.id)}<option value={t.id}>{t.name}</option>{/each}
      </select>
    </Field>
    {#if !ownTeams.length}<p class="text-sm text-amber-800">You are not in a team that can own a service. Ask an admin to add you to one.</p>{/if}
    <Field label="Description" error={fields.description}><input class="input" maxlength="500" bind:value={description} /></Field>
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (open = false)}>Cancel</button>
    <button class="btn-primary" form="new-service" disabled={busy || !teamId}>{busy ? "Creating…" : "Create service"}</button>
  {/snippet}
</Modal>
