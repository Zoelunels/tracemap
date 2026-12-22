<script lang="ts">
  import { page } from "$app/state";
  import { ApiError, fieldErrors } from "#lib/api/client.ts";
  import { api, type Comparison, type Uploaded, type VersionDetail, type VersionSummary } from "#lib/api/index.ts";
  import ChangeList from "#lib/components/ChangeList.svelte";
  import ConfirmDialog from "#lib/components/ConfirmDialog.svelte";
  import Counts from "#lib/components/Counts.svelte";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import ImpactPanel from "#lib/components/ImpactPanel.svelte";
  import Loading from "#lib/components/Loading.svelte";
  import Modal from "#lib/components/Modal.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import ReportsTable from "#lib/components/ReportsTable.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import VersionStatus from "#lib/components/VersionStatus.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { readFileText } from "#lib/files.ts";
  import { formatDateTime, shortHash, splitKey } from "#lib/format.ts";
  import { POLICY_LABEL } from "#lib/labels.ts";
  import { Resource } from "#lib/resource.svelte.ts";

  const id = $derived(page.params.id ?? "");
  const detail = new Resource(() => api.apis.get(ctx.id, id));
  const consumers = new Resource(() => api.apis.consumers(ctx.id, id));
  const reports = new Resource(() => api.apis.reports(ctx.id, id, { limit: 10 }));
  $effect(() => {
    void id;
    if (!ctx.id) return;
    void detail.load();
    void consumers.load();
    void reports.load();
  });
  const reload = () =>
    Promise.all([detail.load({ keepData: true }), reports.load({ keepData: true }), ctx.refresh()]);

  let busy = $state(false);
  let error = $state<unknown>(null);
  let notice = $state("");
  const fields = $derived(fieldErrors(error));

  // Upload a draft
  let upOpen = $state(false);
  let label = $state("");
  let spec = $state("");
  let uploaded = $state<Uploaded | null>(null);
  let previewOpen = $state(false);
  async function onFile(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (f) spec = await readFileText(f).catch((err) => { error = err; return spec; });
  }
  async function upload(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    try {
      uploaded = await api.apis.upload(ctx.id, id, { label, spec });
      upOpen = false;
      previewOpen = true;
      await reload();
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }

  // Publish, with an override when the API asks for one
  let pubOpen = $state(false);
  let target = $state<VersionSummary | null>(null);
  let needsOverride = $state<{ message: string; counts?: Record<string, number>; affected?: number; base?: { label: string } } | null>(null);
  let reason = $state("");
  function askPublish(v: VersionSummary) {
    target = v;
    needsOverride = null;
    reason = "";
    error = null;
    pubOpen = true;
  }
  async function publish() {
    if (!target) return;
    busy = true;
    error = null;
    try {
      const r = await api.apis.publish(ctx.id, id, target.id, needsOverride ? reason : undefined);
      pubOpen = false;
      notice = `${r.label} published${r.outcome === "published_override" ? " with an override" : ""}.`;
      await reload();
    } catch (err) {
      if (err instanceof ApiError && err.code === "OVERRIDE_REQUIRED" && !needsOverride) {
        const d = err.details as { counts?: Record<string, number>; affected?: number; base?: { label: string } } | undefined;
        needsOverride = { message: err.message, ...d };
      } else error = err;
    } finally {
      busy = false;
    }
  }

  // Status changes and discarding drafts
  let act = $state<{ v: VersionSummary; to: "published" | "deprecated" | "retired" | "discard" } | null>(null);
  let actOpen = $state(false);
  const ACT_TEXT = {
    published: "Un-deprecate: it becomes a normal published version again.",
    deprecated: "Mark deprecated: still a valid baseline, but consumers should move off it.",
    retired: "Retire: it is no longer used as a baseline or for resolving dependencies. This cannot be undone.",
    discard: "Discard this draft. It was never published, so nothing depends on it.",
  } as const;
  async function doAct() {
    if (!act) return;
    busy = true;
    error = null;
    try {
      if (act.to === "discard") await api.apis.discard(ctx.id, id, act.v.id);
      else await api.apis.setStatus(ctx.id, id, act.v.id, act.to);
      actOpen = false;
      await reload();
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }

  // Operations of a version, and its raw document
  let shown = $state<VersionDetail | null>(null);
  let shownOpen = $state(false);
  async function showVersion(v: VersionSummary) {
    error = null;
    try {
      shown = await api.apis.version(ctx.id, id, v.id);
      shownOpen = true;
    } catch (err) {
      error = err;
    }
  }
  async function download(v: VersionSummary) {
    error = null;
    try {
      const text = await api.apis.spec(ctx.id, id, v.id);
      const url = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = `${detail.data?.name ?? "api"}-${v.label}.${text.trimStart().startsWith("{") ? "json" : "yaml"}`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      error = err;
    }
  }

  // Compare any two versions
  let base = $state("");
  let head = $state("");
  let cmp = $state<Comparison | null>(null);
  let cmpError = $state<unknown>(null);
  $effect(() => {
    const vs = detail.data?.versions ?? [];
    if (!base && vs.length > 1) base = vs[1]!.id;
    if (!head && vs.length) head = vs[0]!.id;
  });
  async function compare(e: SubmitEvent) {
    e.preventDefault();
    cmp = null;
    cmpError = null;
    try {
      cmp = await api.apis.compare(ctx.id, id, base, head);
    } catch (err) {
      cmpError = err;
    }
  }
</script>

<RequireOrg>
  {#if detail.error}
    <PageHeader title="API" />
    <ErrorBanner error={detail.error} retry={() => detail.load()} />
  {:else if !detail.data}
    <Loading rows={6} />
  {:else}
    {@const d = detail.data}
    <PageHeader title={d.name} subtitle="Provided by {d.serviceName} · {POLICY_LABEL[d.gatePolicy]}">
      {#snippet actions()}
        {#if ctx.can("gate.run")}<a class="btn-secondary" href="/check?api={d.id}">Run a check</a>{/if}
        {#if d.canWrite}<button class="btn-primary" onclick={() => { label = ""; spec = ""; error = null; upOpen = true; }}>Upload version</button>{/if}
      {/snippet}
    </PageHeader>
    <p class="mb-4 text-sm"><a class="text-brand-700 hover:underline" href="/services/{d.serviceId}">← {d.serviceName}</a>{#if d.description}<span class="ml-2 text-slate-600">{d.description}</span>{/if}</p>
    {#if notice}<p class="mb-4 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-900" role="status" data-testid="notice">{notice}</p>{/if}
    {#if error && !upOpen && !pubOpen && !actOpen}<div class="mb-4"><ErrorBanner {error} /></div>{/if}

    <section class="mb-6">
      <h2 class="mb-2 text-base font-semibold">Versions</h2>
      {#if !d.versions.length}
        <p class="card text-sm text-slate-600">No versions yet.{d.canWrite ? " Upload the service's OpenAPI document to create a draft." : ""}</p>
      {:else}
        <div class="card overflow-x-auto p-0">
          <table class="w-full text-sm" data-testid="versions">
            <thead class="bg-slate-50"><tr><th class="th">Version</th><th class="th">Status</th><th class="th">Operations</th><th class="th">Content</th><th class="th">Published</th><th class="th"><span class="sr-only">Actions</span></th></tr></thead>
            <tbody>
              {#each d.versions as v (v.id)}
                <tr class="border-t border-slate-100 align-top" data-label={v.label}>
                  <td class="td"><span class="font-mono font-medium">{v.label}</span><span class="block text-xs text-slate-500">{v.title}</span>
                    {#if v.overrideReason}<span class="mt-1 block max-w-xs text-xs text-amber-800">Override: {v.overrideReason}</span>{/if}</td>
                  <td class="td"><VersionStatus value={v.status} /></td>
                  <td class="td num">{v.operationCount}</td>
                  <td class="td font-mono text-xs text-slate-500">{shortHash(v.contentHash)}</td>
                  <td class="td text-xs whitespace-nowrap text-slate-500">{formatDateTime(v.publishedAt)}</td>
                  <td class="td">
                    <div class="flex flex-wrap justify-end gap-1">
                      <button class="btn-ghost px-2 py-1" onclick={() => showVersion(v)}>Operations</button>
                      <button class="btn-ghost px-2 py-1" onclick={() => download(v)}>Download</button>
                      {#if d.canWrite}
                        {#if v.status === "draft"}
                          <button class="btn-primary px-2.5 py-1" onclick={() => askPublish(v)}>Publish</button>
                          <button class="btn-ghost px-2 py-1 text-red-700" onclick={() => { act = { v, to: "discard" }; error = null; actOpen = true; }}>Discard</button>
                        {:else if v.status === "published"}
                          <button class="btn-ghost px-2 py-1" onclick={() => { act = { v, to: "deprecated" }; error = null; actOpen = true; }}>Deprecate</button>
                          <button class="btn-ghost px-2 py-1 text-red-700" onclick={() => { act = { v, to: "retired" }; error = null; actOpen = true; }}>Retire</button>
                        {:else if v.status === "deprecated"}
                          <button class="btn-ghost px-2 py-1" onclick={() => { act = { v, to: "published" }; error = null; actOpen = true; }}>Un-deprecate</button>
                          <button class="btn-ghost px-2 py-1 text-red-700" onclick={() => { act = { v, to: "retired" }; error = null; actOpen = true; }}>Retire</button>
                        {/if}
                      {/if}
                    </div>
                  </td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {/if}
    </section>

    {#if d.versions.length > 1}
      <section class="mb-6" data-testid="compare">
        <h2 class="mb-2 text-base font-semibold">Compare versions</h2>
        <form class="card mb-3 flex flex-wrap items-end gap-3" onsubmit={compare}>
          <label class="block"><span class="label">Base (old)</span><select class="input w-auto font-mono" bind:value={base}>{#each d.versions as v (v.id)}<option value={v.id}>{v.label} ({v.status})</option>{/each}</select></label>
          <label class="block"><span class="label">Head (new)</span><select class="input w-auto font-mono" bind:value={head}>{#each d.versions as v (v.id)}<option value={v.id}>{v.label} ({v.status})</option>{/each}</select></label>
          <button class="btn-secondary" disabled={!base || !head || base === head}>Compare</button>
        </form>
        {#if cmpError}<ErrorBanner error={cmpError} />{/if}
        {#if cmp}
          <div class="space-y-4">
            <p class="text-sm">From <code>{cmp.base.label}</code> to <code>{cmp.head.label}</code>{cmp.diff.complete ? "" : " (analysis incomplete)"}</p>
            <Counts counts={cmp.diff.counts} />
            <ChangeList changes={cmp.diff.changes} />
            <ImpactPanel impact={cmp.impact} />
          </div>
        {/if}
      </section>
    {/if}

    <section class="mb-6" data-testid="consumers">
      <h2 class="mb-2 text-base font-semibold">Who depends on this API</h2>
      {#if consumers.error}
        <ErrorBanner error={consumers.error} retry={() => consumers.load()} />
      {:else if !consumers.data}
        <Loading rows={2} />
      {:else if !consumers.data.direct.length}
        <p class="card text-sm text-slate-600">No service has declared a dependency on this API.</p>
      {:else}
        <div class="grid gap-4 lg:grid-cols-2">
          <div class="card">
            <h3 class="mb-2 text-sm font-semibold">Direct ({consumers.data.direct.length})</h3>
            <ul class="space-y-2 text-sm">
              {#each consumers.data.direct as c (c.service.id)}
                <li><a class="font-mono font-medium text-brand-700 hover:underline" href="/services/{c.service.id}">{c.service.name}</a>
                  <span class="block font-mono text-xs text-slate-500">{c.operations.map((o) => { const k = splitKey(o); return `${k.method} ${k.path}`.trim(); }).join(", ")}</span></li>
              {/each}
            </ul>
          </div>
          <div class="card">
            <h3 class="mb-2 text-sm font-semibold">Indirect ({consumers.data.indirect.length})</h3>
            {#if consumers.data.indirect.length}
              <ul class="space-y-2 text-sm">
                {#each consumers.data.indirect as c (c.service.id)}
                  <li><a class="font-mono font-medium text-brand-700 hover:underline" href="/services/{c.service.id}">{c.service.name}</a>
                    <span class="block font-mono text-xs text-slate-500">{c.path.map((p) => p.name).join(" → ")}</span></li>
                {/each}
              </ul>
            {:else}<p class="text-sm text-slate-600">None.</p>{/if}
          </div>
        </div>
      {/if}
    </section>

    <section>
      <h2 class="mb-2 text-base font-semibold">Recent reports</h2>
      {#if reports.data?.items.length}<ReportsTable items={reports.data.items} showApi={false} />{:else if reports.data}<p class="card text-sm text-slate-600">No reports yet.</p>{/if}
    </section>
  {/if}
</RequireOrg>

<Modal bind:open={upOpen} title="Upload a version" wide>
  <form id="upload" class="space-y-3" onsubmit={upload}>
    {#if error && !Object.keys(fields).length}<ErrorBanner {error} />{/if}
    <p class="text-sm text-slate-600">The upload becomes a draft. You see what changed and who is affected before deciding to publish it.</p>
    <Field label="Version label (semantic version)" error={fields.label} hint="Must be higher than every published version of the same major line"><input class="input font-mono" required placeholder="1.3.0" bind:value={label} /></Field>
    <Field label="OpenAPI 3.0 or 3.1 document (JSON or YAML, up to 2 MiB)" error={fields.spec}><textarea class="input h-64 font-mono text-xs" required spellcheck="false" bind:value={spec}></textarea></Field>
    <label class="block text-sm"><span class="label">Or load a file</span><input type="file" accept=".json,.yaml,.yml,application/json,application/yaml,text/yaml" onchange={onFile} /></label>
  </form>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (upOpen = false)}>Cancel</button>
    <button class="btn-primary" form="upload" disabled={busy || !label || !spec}>{busy ? "Analysing…" : "Upload draft"}</button>
  {/snippet}
</Modal>

<Modal bind:open={previewOpen} title={uploaded ? `Draft ${uploaded.label} uploaded` : "Draft"} wide>
  {#if uploaded}
    <div class="space-y-4" data-testid="upload-preview">
      <p class="text-sm">{uploaded.operationCount} operations. {uploaded.preview.base ? `Compared with ${uploaded.preview.base.label}:` : "No earlier published version to compare with."}</p>
      {#if uploaded.preview.diff}
        <Counts counts={uploaded.preview.diff.counts} />
        <ChangeList changes={uploaded.preview.diff.changes} />
        <ImpactPanel impact={uploaded.preview.impact} />
      {/if}
    </div>
  {/if}
  {#snippet footer()}<button class="btn-primary" onclick={() => (previewOpen = false)}>Done</button>{/snippet}
</Modal>

<Modal bind:open={pubOpen} title={target ? `Publish ${target.label}` : "Publish"}>
  <div class="space-y-3 text-sm" data-testid="publish-dialog">
    {#if error}<ErrorBanner {error} />{/if}
    {#if !needsOverride}
      <p>Publishing makes {target?.label} the baseline for future checks. Published versions cannot be edited or deleted.</p>
    {:else}
      <div class="rounded-lg border border-amber-300 bg-amber-50 p-3 text-amber-900" role="alert" data-testid="override-required">
        <p class="font-medium">{needsOverride.message}</p>
        {#if needsOverride.counts}<p class="mt-1">{needsOverride.counts.breaking ?? 0} breaking, {needsOverride.counts.unknown ?? 0} unknown{needsOverride.affected !== undefined ? `; ${needsOverride.affected} consuming service(s) affected` : ""}.</p>{/if}
      </div>
      {#if ctx.can("version.override")}
        <Field label="Reason for publishing anyway (10–500 characters, recorded in the audit log)" error={fields.overrideReason}>
          <textarea class="input h-24" minlength="10" maxlength="500" bind:value={reason}></textarea>
        </Field>
      {:else}
        <p>Only an owner or admin can publish over breaking changes. Alternatively, upload it again with a new major version.</p>
      {/if}
    {/if}
  </div>
  {#snippet footer()}
    <button class="btn-secondary" onclick={() => (pubOpen = false)} disabled={busy}>Cancel</button>
    {#if !needsOverride}
      <button class="btn-primary" onclick={publish} disabled={busy}>{busy ? "Checking…" : "Publish"}</button>
    {:else if ctx.can("version.override")}
      <button class="btn-danger" onclick={publish} disabled={busy || reason.trim().length < 10}>{busy ? "Publishing…" : "Publish with override"}</button>
    {/if}
  {/snippet}
</Modal>

<ConfirmDialog bind:open={actOpen} title={act ? `${act.v.label}: ${act.to === "discard" ? "discard draft" : act.to === "published" ? "un-deprecate" : act.to}` : ""}
  confirmLabel={act?.to === "discard" ? "Discard" : "Confirm"} danger={act?.to === "retired" || act?.to === "discard"} {busy} onconfirm={doAct}>
  {#if error}<ErrorBanner {error} />{/if}
  <p>{act ? ACT_TEXT[act.to] : ""}</p>
</ConfirmDialog>

<Modal bind:open={shownOpen} title={shown ? `${shown.label} · ${shown.operations.length} operations` : ""} wide>
  {#if shown}
    <p class="mb-2 text-xs text-slate-500">Uploaded {formatDateTime(shown.createdAt)} by {shown.createdByTokenName ? `CI token "${shown.createdByTokenName}"` : shown.createdByName} · {shown.format.toUpperCase()} · sha256 {shortHash(shown.contentHash)}</p>
    <ul class="divide-y divide-slate-100 font-mono text-xs" data-testid="operations">
      {#each shown.operations as o (o.key)}
        <li class="flex gap-3 py-1.5"><span class="w-14 font-semibold">{o.method}</span><span class="flex-1">{o.path}</span><span class="text-slate-500">{o.operationId ?? ""}</span>{#if o.deprecated}<span class="chip bg-amber-100 text-amber-900">deprecated</span>{/if}</li>
      {/each}
    </ul>
  {/if}
</Modal>
