<script lang="ts">
  import { api } from "#lib/api/index.ts";
  import { ctx } from "#lib/context.svelte.ts";

  /** Operation keys the consumer calls; null means the whole API. */
  let { apiId, selected = $bindable<string[] | null>(null) }: { apiId: string; selected?: string[] | null } = $props();

  let ops = $state<{ key: string; path: string; method: string; operationId: string | null }[]>([]);
  let note = $state("");
  $effect(() => {
    ops = [];
    note = "";
    selected = null;
    if (!apiId || !ctx.id) return;
    const want = apiId;
    void (async () => {
      const d = await api.apis.get(ctx.id, want);
      // Operations of the newest version that is not retired (a draft counts: consumers may prepare for it).
      const v = d.versions.find((x) => x.status === "published") ?? d.versions.find((x) => x.status !== "retired");
      if (!v) {
        if (want === apiId) note = "This API has no version yet, so only a whole-API dependency can be declared.";
        return;
      }
      const detail = await api.apis.version(ctx.id, want, v.id);
      if (want === apiId) ops = detail.operations;
    })().catch(() => (note = "Could not load the API's operations."));
  });
  const toggle = (k: string) => {
    const cur = selected ?? [];
    selected = cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k];
  };
</script>

<fieldset class="space-y-2">
  <legend class="label">Operations used</legend>
  <label class="flex items-center gap-2 text-sm"><input type="radio" name="scope" checked={selected === null} onchange={() => (selected = null)} /> The whole API (any change can affect it)</label>
  <label class="flex items-center gap-2 text-sm"><input type="radio" name="scope" checked={selected !== null} disabled={!ops.length} onchange={() => (selected = [])} /> Only these operations</label>
  {#if note}<p class="text-xs text-slate-500">{note}</p>{/if}
  {#if selected !== null}
    <ul class="max-h-56 space-y-1 overflow-y-auto rounded-lg border border-slate-200 p-2" data-testid="operation-options">
      {#each ops as o (o.key)}
        <li><label class="flex items-center gap-2 font-mono text-xs"><input type="checkbox" checked={selected.includes(o.key)} onchange={() => toggle(o.key)} /><span class="w-14 font-semibold">{o.method}</span>{o.path}{#if o.operationId}<span class="text-slate-400">· {o.operationId}</span>{/if}</label></li>
      {/each}
    </ul>
  {/if}
</fieldset>
