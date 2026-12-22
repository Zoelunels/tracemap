<script lang="ts">
  import { page } from "$app/state";
  import { fieldErrors } from "#lib/api/client.ts";
  import { type ApiSummary, api, type CheckResult } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import Field from "#lib/components/Field.svelte";
  import GateResult from "#lib/components/GateResult.svelte";
  import PageHeader from "#lib/components/PageHeader.svelte";
  import RequireOrg from "#lib/components/RequireOrg.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { readFileText } from "#lib/files.ts";

  let apis = $state<ApiSummary[]>([]);
  let apiId = $state(page.url.searchParams.get("api") ?? "");
  let label = $state("");
  let spec = $state("");
  let busy = $state(false);
  let error = $state<unknown>(null);
  let result = $state<CheckResult | null>(null);
  const fields = $derived(fieldErrors(error));

  $effect(() => {
    if (!ctx.id) return;
    void api.apis.list(ctx.id).then((r) => {
      apis = r.items;
      if (!apiId || !apis.some((a) => a.id === apiId)) apiId = apis[0]?.id ?? "";
    }, (err) => (error = err));
  });

  async function onFile(e: Event) {
    const f = (e.currentTarget as HTMLInputElement).files?.[0];
    if (f) spec = await readFileText(f).catch((err) => { error = err; return spec; });
  }
  async function run(e: SubmitEvent) {
    e.preventDefault();
    busy = true;
    error = null;
    result = null;
    try {
      result = await api.apis.check(ctx.id, apiId, { spec, label: label || undefined });
    } catch (err) {
      error = err;
    } finally {
      busy = false;
    }
  }
</script>

<PageHeader title="Run a check" subtitle="The same gate CI calls: compares a candidate document with the latest published version and lists who is affected. Nothing is published." />

<RequireOrg>
  <div class="grid gap-6 xl:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
    <form class="card space-y-3 self-start" onsubmit={run}>
      {#if error && !Object.keys(fields).length}<ErrorBanner {error} />{/if}
      <Field label="API">
        <select class="input" required bind:value={apiId}>
          {#each apis as a (a.id)}<option value={a.id}>{a.serviceName}/{a.name}{a.latest ? ` (latest ${a.latest})` : ""}</option>{/each}
        </select>
      </Field>
      <Field label="Candidate version label (optional)" error={fields.label} hint="With a label, a major bump allows breaking changes (they warn instead of failing).">
        <input class="input font-mono" placeholder="2.0.0" bind:value={label} />
      </Field>
      <Field label="OpenAPI document (JSON or YAML, up to 2 MiB)" error={fields.spec}>
        <textarea class="input h-72 font-mono text-xs" required spellcheck="false" bind:value={spec}></textarea>
      </Field>
      <label class="block text-sm"><span class="label">Or load a file</span><input type="file" accept=".json,.yaml,.yml,application/json,application/yaml,text/yaml" onchange={onFile} /></label>
      <button class="btn-primary w-full" disabled={busy || !apiId || !spec}>{busy ? "Analysing…" : "Run check"}</button>
      <p class="text-xs text-slate-500">Remote <code>$ref</code>s are refused; only references inside the document are followed.</p>
    </form>
    <div>
      {#if result}<GateResult {result} />{:else}<p class="text-sm text-slate-500">The result appears here.</p>{/if}
    </div>
  </div>
</RequireOrg>
