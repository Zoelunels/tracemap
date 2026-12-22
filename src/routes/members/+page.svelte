<script lang="ts">
  import { fieldErrors } from "#lib/api/client.ts";
  import { api, type Member, type Role } from "#lib/api/index.ts";
  import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { ROLE_HELP, ROLE_LABEL } from "#lib/permissions.ts";
  import { Resource } from "#lib/resource.svelte.ts";
  import { session } from "#lib/session.svelte.ts";

  const members = new Resource(() => api.members.list(ctx.id));
  $effect(() => {
    if (ctx.id) void members.load();
  });
  // Only an owner may grant or take away ownership; the API enforces the same rule.
  const assignable = $derived<Role[]>(ctx.role === "owner" ? ["owner", "admin", "maintainer", "viewer"] : ["admin", "maintainer", "viewer"]);
  const canChange = (m: Member) => ctx.can("members.manage") && (ctx.role === "owner" || m.role !== "owner");

  let open = $state(false);
  let email = $state("");
  let role = $state<Role>("viewer");
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  async function add(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      await api.members.add(ctx.id, { email, role });
      open = false;
      await Promise.all([members.load({ keepData: true }), ctx.refresh()]);
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  async function setRole(m: Member, to: Role) {
    error = null;
    try {
      await api.members.setRole(ctx.id, m.userId, to);
      await members.load({ keepData: true });
      if (m.userId === session.user?.id) await ctx.refresh();
    } catch (err) {
      error = err;
      await members.load({ keepData: true });
    }
  }
  let removing = $state<Member | null>(null);
  let removeOpen = $state(false);
  async function remove() {
    if (!removing) return;
    busy = true;
    error = null;
    try {
      await api.members.remove(ctx.id, removing.userId);
      removeOpen = false;
      await Promise.all([members.load({ keepData: true }), ctx.refresh()]);
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<PageHeader title="Members" subtitle="People in this organization and what their role allows.">
  {#snippet actions()}
    {#if ctx.can("members.manage")}<button class="btn-primary" onclick={() => { email = ""; role = "viewer"; error = null; open = true; }}>Add member</button>{/if}
  {/snippet}
</PageHeader>

<RequireOrg>
  {#if error && !open && !removeOpen}<div class="mb-4"><ErrorBanner {error} /></div>{/if}
  {#if members.error}
    <ErrorBanner error={members.error} retry={() => members.load()} />
  {:else if !members.data}
    <Loading rows={4} />
  {:else}
    <div class="card overflow-x-auto p-0">
      <table class="w-full text-sm" data-testid="member-list">
        <thead class="bg-slate-50"><tr><th class="th">Name</th><th class="th">Email</th><th class="th">Role</th><th class="th">Teams</th><th class="th"><span class="sr-only">Actions</span></th></tr></thead>
        <tbody>
          {#each members.data.items as m (m.userId)}
            <tr class="border-t border-slate-100">
              <td class="td">{m.name}{m.userId === session.user?.id ? " (you)" : ""}</td>
              <td class="td text-slate-600">{m.email}</td>
              <td class="td">
                {#if canChange(m)}
                  <select class="input w-auto py-1" aria-label="Role of {m.name}" value={m.role} onchange={(e) => setRole(m, e.currentTarget.value as Role)}>
                    {#each assignable as r (r)}<option value={r}>{ROLE_LABEL[r]}</option>{/each}
                  </select>
                {:else}{ROLE_LABEL[m.role]}{/if}
              </td>
              <td class="td font-mono text-xs">{m.teams.join(", ")}</td>
              <td class="td text-right">{#if canChange(m)}<button class="btn-ghost px-2 py-1 text-red-700" onclick={() => { removing = m; error = null; removeOpen = true; }}>Remove</button>{/if}</td>
            </tr>
          {/each}
        </tbody>
      </table>
    </div>
    <dl class="mt-4 grid gap-2 text-xs text-slate-600 sm:grid-cols-2">
      {#each Object.entries(ROLE_HELP) as [r, help] (r)}<div><dt class="inline font-semibold">{ROLE_LABEL[r as Role]}:</dt> <dd class="inline">{help}</dd></div>{/each}
    </dl>
  {/if}
</RequireOrg>

<Modal bind:open title="Add a member">
  <form id="add-member" class="space-y-3" onsubmit={add}>
    {#if error && !Object.keys(fields).length}<ErrorBanner {error} />{/if}
    <p class="text-sm text-slate-600">The person must already have a TraceMap account. No email is sent.</p>
    <Field label="Email" error={fields.email}><input class="input" type="email" required bind:value={email} /></Field>
    <Field label="Role" error={fields.role}>
      <select class="input" bind:value={role}>{#each assignable as r (r)}<option value={r}>{ROLE_LABEL[r]}</option>{/each}</select>
    </Field>
    <p class="text-xs text-slate-500">{ROLE_HELP[role]}</p>
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (open = false)}>Cancel</button>
    <button class="btn-primary" form="add-member" disabled={busy}>{busy ? "Adding…" : "Add"}</button>
  {/snippet}
</Modal>

<ConfirmDialog bind:open={removeOpen} title="Remove member" confirmLabel="Remove" danger {busy} onconfirm={remove}>
  {#if error}<ErrorBanner {error} />{/if}
  <p>Remove {removing?.name} from {ctx.org?.name}? They lose access immediately. Their past actions stay in the audit log.</p>
</ConfirmDialog>
