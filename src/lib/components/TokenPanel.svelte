<script lang="ts">
  import { fieldErrors } from "#lib/api/client.ts";
  import { api, type Scope, type TokenCreated } from "#lib/api/index.ts";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDate, formatDateTime } from "#lib/format.ts";
  import { Resource } from "#lib/resource.svelte.ts";
  import ConfirmDialog from "./ConfirmDialog.svelte";
  import ErrorBanner from "./ErrorBanner.svelte";
  import Field from "./Field.svelte";
  import Loading from "./Loading.svelte";
  import Modal from "./Modal.svelte";

  let { serviceId }: { serviceId: string } = $props();
  const tokens = new Resource(() => api.services.tokens(ctx.id, serviceId));
  $effect(() => {
    void serviceId;
    if (ctx.id) void tokens.load();
  });

  const SCOPES: { id: Scope; help: string }[] = [
    { id: "check", help: "Run the gate on a candidate spec (POST /gate/check)" },
    { id: "upload", help: "Upload a draft version (POST /ci/versions)" },
    { id: "manifest", help: "Replace this service's manifest (PUT /ci/manifest)" },
  ];
  let open = $state(false);
  let name = $state("");
  let scopes = $state<Scope[]>(["check"]);
  let days = $state<number | "">(90);
  let busy = $state(false);
  let error = $state<unknown>(null);
  let created = $state<TokenCreated | null>(null);
  let copied = $state(false);
  const fields = $derived(fieldErrors(error));
  async function create(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      created = await api.services.createToken(ctx.id, serviceId, { name, scopes, expiresInDays: days === "" ? undefined : days });
      open = false;
      await tokens.load({ keepData: true });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
  async function copy() {
    if (!created) return;
    await navigator.clipboard.writeText(created.token).then(() => (copied = true), () => undefined);
  }
  let revoking = $state<{ id: string; name: string } | null>(null);
  let revokeOpen = $state(false);
  let revokeError = $state<unknown>(null);
  async function revoke() {
    if (!revoking) return;
    busy = true;
    revokeError = null;
    try {
      await api.services.revokeToken(ctx.id, revoking.id);
      revokeOpen = false;
      await tokens.load({ keepData: true });
    } catch (err) {
      revokeError = err;
    } finally {
      busy = false;
    }
  }
</script>

<section class="card" data-testid="tokens">
  <div class="mb-2 flex items-center justify-between gap-2">
    <h2 class="text-base font-semibold">CI tokens</h2>
    <button class="btn-secondary px-3 py-1" onclick={() => { name = ""; scopes = ["check"]; error = null; open = true; }}>New token</button>
  </div>
  <p class="mb-3 text-xs text-slate-500">Tokens act for this service only. The secret is shown once; TraceMap stores only its SHA-256.</p>
  {#if created}
    <div class="mb-3 rounded-lg border border-emerald-300 bg-emerald-50 p-3 text-sm" role="status" data-testid="token-secret">
      <p class="font-medium text-emerald-900">Token "{created.name}" created. Copy it now; it will not be shown again.</p>
      <div class="mt-2 flex gap-2"><input class="input font-mono text-xs" readonly value={created.token} aria-label="Token secret" /><button class="btn-secondary" onclick={copy}>{copied ? "Copied" : "Copy"}</button></div>
      <button class="mt-2 text-xs text-emerald-900 underline" onclick={() => { created = null; copied = false; }}>I have stored it</button>
    </div>
  {/if}
  {#if tokens.error}
    <ErrorBanner error={tokens.error} retry={() => tokens.load()} />
  {:else if !tokens.data}
    <Loading rows={2} />
  {:else if !tokens.data.items.length}
    <p class="text-sm text-slate-600">No tokens.</p>
  {:else}
    <ul class="divide-y divide-slate-100 text-sm">
      {#each tokens.data.items as t (t.id)}
        <li class="flex flex-wrap items-center justify-between gap-2 py-2">
          <div>
            <p class="font-medium">{t.name} <code class="text-xs text-slate-500">{t.prefix}…</code></p>
            <p class="text-xs text-slate-500">{t.scopes.join(", ")} · {t.revokedAt ? `revoked ${formatDate(t.revokedAt)}` : t.expiresAt ? `expires ${formatDate(t.expiresAt)}` : "no expiry"} · {t.lastUsedAt ? `last used ${formatDateTime(t.lastUsedAt)}` : "never used"}</p>
          </div>
          {#if !t.revokedAt}<button class="btn-ghost px-2 py-1 text-red-700" onclick={() => { revoking = t; revokeError = null; revokeOpen = true; }}>Revoke</button>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<Modal bind:open title="New CI token">
  <form id="new-token" class="space-y-3" onsubmit={create}>
    {#if error && !Object.keys(fields).length}<ErrorBanner {error} />{/if}
    <Field label="Name" error={fields.name} hint="Where it is used, e.g. orders pipeline"><input class="input" required maxlength="100" bind:value={name} /></Field>
    <fieldset class="space-y-1.5"><legend class="label">Scopes</legend>
      {#each SCOPES as s (s.id)}
        <label class="flex items-start gap-2 text-sm"><input type="checkbox" class="mt-1" value={s.id} bind:group={scopes} /><span><code>{s.id}</code> <span class="text-slate-500">{s.help}</span></span></label>
      {/each}
      {#if fields.scopes}<p class="text-xs text-red-700">{fields.scopes}</p>{/if}
    </fieldset>
    <Field label="Expires after (days, empty for never)" error={fields.expiresInDays}><input class="input" type="number" min="1" max="365" bind:value={days} /></Field>
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (open = false)}>Cancel</button>
    <button class="btn-primary" form="new-token" disabled={busy || !scopes.length}>{busy ? "Creating…" : "Create token"}</button>
  {/snippet}
</Modal>

<ConfirmDialog bind:open={revokeOpen} title="Revoke token" confirmLabel="Revoke" danger {busy} onconfirm={revoke}>
  {#if revokeError}<ErrorBanner error={revokeError} />{/if}
  <p>Pipelines using "{revoking?.name}" get 401 from the next request. This cannot be undone.</p>
</ConfirmDialog>
