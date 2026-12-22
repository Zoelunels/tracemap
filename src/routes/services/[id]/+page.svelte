<script lang="ts">
  import { page } from "$app/state";
  import { errorMessage, fieldErrors } from "#lib/api/client.ts";
  import { type ApiSummary, api, type GatePolicy } from "#lib/api/index.ts";
  import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import OperationPicker from "#lib/components/OperationPicker.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import TokenPanel from "#lib/components/TokenPanel.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { formatDateTime, splitKey } from "#lib/format.ts";
  import { POLICY_LABEL } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const id = $derived(page.params.id ?? "");
  const svc = new Resource(() => api.services.get(ctx.id, id));
  $effect(() => {
    void id;
    if (ctx.id) void svc.load();
  });
  const reload = () => Promise.all([svc.load({ keepData: true }), ctx.refresh()]);

  // New API
  let apiOpen = $state(false);
  let apiName = $state("");
  let apiDesc = $state("");
  let policy = $state<GatePolicy>("any_breaking");
  let busy = $state(false);
  let error = $state<unknown>(null);
  const fields = $derived(fieldErrors(error));
  async function createApi(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      await api.services.createApi(ctx.id, id, { name: apiName, description: apiDesc || undefined, gatePolicy: policy });
      apiOpen = false;
      await reload();
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }

  // New dependency (manual)
  let depOpen = $state(false);
  let allApis = $state<ApiSummary[]>([]);
  let depApi = $state("");
  let depOps = $state<string[] | null>(null);
  const others = $derived(allApis.filter((a) => a.serviceId !== id));
  async function openDep() {
    error = null;
    depOpen = true;
    allApis = (await api.apis.list(ctx.id).catch(() => ({ items: [] }))).items;
    depApi = others[0]?.id ?? "";
  }
  async function createDep(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      await api.dependencies.create(ctx.id, { consumerServiceId: id, apiId: depApi, operations: depOps });
      depOpen = false;
      await reload();
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }

  // Remove a manual dependency
  let removing = $state<{ id: string; label: string } | null>(null);
  let removeOpen = $state(false);
  async function removeDep() {
    if (!removing) return;
    busy = true;
    error = null;
    try {
      await api.dependencies.remove(ctx.id, removing.id);
      removeOpen = false;
      await reload();
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }

  // Manifest
  let mfOpen = $state(false);
  let mfText = $state("");
  let mfResult = $state("");
  function openManifest() {
    const s = svc.data;
    if (!s) return;
    const byApi = new Map<string, string[] | null>();
    for (const d of s.consumes.filter((x) => x.source === "manifest")) {
      const k = `${d.providerServiceName}/${d.apiName}`;
      const cur = byApi.get(k);
      byApi.set(k, d.operationKey === null || cur === null ? null : [...(cur ?? []), d.operationKey]);
    }
    const entries = [...byApi].map(([a, ops]) => (ops ? { api: a, operations: ops } : { api: a }));
    mfText = JSON.stringify({ dependencies: entries.length ? entries : [{ api: "service/api", operations: ["GET /path"] }] }, null, 2);
    error = null;
    mfOpen = true;
  }
  async function submitManifest(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      let parsed: { dependencies?: unknown };
      try {
        parsed = JSON.parse(mfText) as { dependencies?: unknown };
      } catch {
        throw new Error("The manifest is not valid JSON.");
      }
      if (!Array.isArray(parsed.dependencies)) throw new Error('The manifest needs a "dependencies" array.');
      const r = await api.services.manifest(ctx.id, id, parsed.dependencies as { api: string; operations?: string[] | null }[]);
      mfResult = `Manifest accepted: ${r.dependencies} dependencies (${r.added} added, ${r.removed} removed).`;
      mfOpen = false;
      await reload();
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<RequireOrg>
  {#if svc.error}
    <PageHeader title="Service" />
    <ErrorBanner error={svc.error} retry={() => svc.load()} />
  {:else if !svc.data}
    <Loading rows={6} />
  {:else}
    {@const s = svc.data}
    <PageHeader title={s.name} subtitle="{s.description ?? 'No description'} · owned by {s.teamName}">
      {#snippet actions()}
        {#if s.canWrite}<button class="btn-primary" onclick={() => { apiName = ""; apiDesc = ""; policy = "any_breaking"; error = null; apiOpen = true; }}>New API</button>{/if}
      {/snippet}
    </PageHeader>
    {#if !s.canWrite}<p class="mb-4 text-xs text-slate-500" data-testid="read-only">Read-only: only owners, admins and maintainers of {s.teamName} change this service.</p>{/if}
    {#if mfResult}<p class="mb-4 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-900" role="status">{mfResult}</p>{/if}
    {#if error && !apiOpen && !depOpen && !mfOpen && !removeOpen}<div class="mb-4"><ErrorBanner {error} /></div>{/if}

    <div class="grid gap-6 lg:grid-cols-2">
      <section class="card" data-testid="provides">
        <h2 class="mb-2 text-base font-semibold">Provides</h2>
        {#if s.apis.length}
          <ul class="divide-y divide-slate-100 text-sm">
            {#each s.apis as a (a.id)}
              <li class="flex items-center justify-between gap-2 py-2">
                <a class="font-mono font-medium text-brand-700 hover:underline" href="/apis/{a.id}">{a.name}</a>
                <span class="text-xs text-slate-500">{a.latest ? `latest ${a.latest}` : "no published version"} · {POLICY_LABEL[a.gatePolicy]}</span>
              </li>
            {/each}
          </ul>
        {:else}<p class="text-sm text-slate-600">No APIs.</p>{/if}
      </section>

      <section class="card" data-testid="consumed-by">
        <h2 class="mb-2 text-base font-semibold">Consumed by</h2>
        {#if s.consumedBy.length}
          <ul class="divide-y divide-slate-100 text-sm">
            {#each s.consumedBy as d (d.id)}
              {@const k = splitKey(d.operationKey)}
              <li class="py-2"><a class="font-mono font-medium text-brand-700 hover:underline" href="/services/{d.consumerServiceId}">{d.consumerServiceName}</a>
                <span class="block font-mono text-xs text-slate-500">{d.apiName}: {k.method} {k.path} · {d.source}</span></li>
            {/each}
          </ul>
        {:else}<p class="text-sm text-slate-600">No declared consumers.</p>{/if}
      </section>

      <section class="card lg:col-span-2" data-testid="consumes">
        <div class="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-base font-semibold">Consumes</h2>
          {#if s.canWrite}<div class="flex gap-2"><button class="btn-secondary px-3 py-1" onclick={openDep}>Declare dependency</button><button class="btn-secondary px-3 py-1" onclick={openManifest}>Edit manifest</button></div>{/if}
        </div>
        <p class="mb-3 text-xs text-slate-500">{s.manifest ? `Manifest: ${s.manifest.entries} entries, submitted ${formatDateTime(s.manifest.createdAt)}.` : "No manifest submitted."} Manifest entries are replaced as a whole by the next manifest; manual ones are removed one by one.</p>
        {#if s.consumes.length}
          <table class="w-full text-sm">
            <thead class="bg-slate-50"><tr><th class="th">Provider</th><th class="th">API</th><th class="th">Operation</th><th class="th">Source</th><th class="th"><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {#each s.consumes as d (d.id)}
                {@const k = splitKey(d.operationKey)}
                <tr class="border-t border-slate-100">
                  <td class="td"><a class="font-mono text-brand-700 hover:underline" href="/services/{d.providerServiceId}">{d.providerServiceName}</a></td>
                  <td class="td"><a class="font-mono hover:underline" href="/apis/{d.apiId}">{d.apiName}</a></td>
                  <td class="td font-mono text-xs">{k.method} {k.path}</td>
                  <td class="td text-xs">{d.source}</td>
                  <td class="td text-right">{#if s.canWrite && d.source === "manual"}<button class="btn-ghost px-2 py-1 text-red-700" onclick={() => { removing = { id: d.id, label: `${d.apiName} ${d.operationKey ?? "(whole API)"}` }; error = null; removeOpen = true; }}>Remove</button>{/if}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        {:else}<p class="text-sm text-slate-600">This service declares no dependencies.</p>{/if}
      </section>

      {#if s.canWrite}<div class="lg:col-span-2"><TokenPanel serviceId={s.id} /></div>{/if}
    </div>
  {/if}
</RequireOrg>

<Modal bind:open={apiOpen} title="New API">
  <form id="new-api" class="space-y-3" onsubmit={createApi}>
    {#if error && !Object.keys(fields).length}<ErrorBanner {error} />{/if}
    <Field label="Name" error={fields.name} hint="e.g. orders-api"><input class="input font-mono" required bind:value={apiName} /></Field>
    <Field label="Description" error={fields.description}><input class="input" maxlength="500" bind:value={apiDesc} /></Field>
    <fieldset class="space-y-1"><legend class="label">Gate policy</legend>
      <label class="flex items-start gap-2 text-sm"><input type="radio" class="mt-1" value="any_breaking" bind:group={policy} /><span>{POLICY_LABEL.any_breaking} <span class="block text-xs text-slate-500">Safest: any breaking change fails CI unless the major version goes up.</span></span></label>
      <label class="flex items-start gap-2 text-sm"><input type="radio" class="mt-1" value="consumers_only" bind:group={policy} /><span>{POLICY_LABEL.consumers_only} <span class="block text-xs text-slate-500">Breaking changes to operations nobody declared warn instead. Undeclared callers are invisible.</span></span></label>
    </fieldset>
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (apiOpen = false)}>Cancel</button>
    <button class="btn-primary" form="new-api" disabled={busy}>{busy ? "Creating…" : "Create API"}</button>
  {/snippet}
</Modal>

<Modal bind:open={depOpen} title="Declare a dependency">
  <form id="new-dep" class="space-y-3" onsubmit={createDep}>
    {#if error}<ErrorBanner {error} />{/if}
    <Field label="API this service calls">
      <select class="input" required bind:value={depApi}>
        {#each others as a (a.id)}<option value={a.id}>{a.serviceName}/{a.name}</option>{/each}
      </select>
    </Field>
    {#if depApi}<OperationPicker apiId={depApi} bind:selected={depOps} />{/if}
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (depOpen = false)}>Cancel</button>
    <button class="btn-primary" form="new-dep" disabled={busy || !depApi || (depOps !== null && !depOps.length)}>{busy ? "Saving…" : "Declare"}</button>
  {/snippet}
</Modal>

<Modal bind:open={mfOpen} title="Consumer manifest" wide>
  <form id="manifest" class="space-y-3" onsubmit={submitManifest}>
    {#if error}<p role="alert" class="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{errorMessage(error)}</p>{/if}
    <p class="text-sm text-slate-600">Every API this service calls, as <code>service/api</code>, with the operations it uses (<code>METHOD /path</code> or an operationId). Leave out <code>operations</code> for the whole API. Nothing is saved unless every entry is valid. CI can submit the same document with a <code>manifest</code>-scoped token.</p>
    <textarea class="input h-80 font-mono text-xs" spellcheck="false" bind:value={mfText} aria-label="Manifest JSON"></textarea>
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (mfOpen = false)}>Cancel</button>
    <button class="btn-primary" form="manifest" disabled={busy}>{busy ? "Submitting…" : "Replace manifest"}</button>
  {/snippet}
</Modal>

<ConfirmDialog bind:open={removeOpen} title="Remove dependency" confirmLabel="Remove" danger {busy} onconfirm={removeDep}>
  {#if error}<ErrorBanner {error} />{/if}
  <p>Stop tracking <code>{removing?.label}</code>? Future checks will no longer report this service as affected by it.</p>
</ConfirmDialog>
