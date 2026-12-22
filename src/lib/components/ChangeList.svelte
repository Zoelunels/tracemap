<script lang="ts">
  import type { Change, Severity as Sev } from "#lib/api/schemas.ts";
  import { show, splitKey } from "#lib/format.ts";
  import { SEVERITY, SEVERITY_ORDER } from "#lib/labels.ts";
  import EmptyState from "./EmptyState.svelte";
  import Severity from "./Severity.svelte";

  let { changes, emptyText = "The two documents are semantically identical." }: { changes: Change[]; emptyText?: string } =
    $props();

  const present = $derived(SEVERITY_ORDER.filter((s) => changes.some((c) => c.severity === s)));
  let hidden = $state<Sev[]>([]);
  const rank = (s: Sev) => SEVERITY_ORDER.indexOf(s);

  /** Grouped by operation (document-level changes first), worst severity first inside each group. */
  const groups = $derived.by(() => {
    const map = new Map<string, Change[]>();
    for (const c of changes) {
      if (hidden.includes(c.severity)) continue;
      const k = c.operation ?? "";
      map.set(k, [...(map.get(k) ?? []), c]);
    }
    return [...map.entries()]
      .map(([op, list]) => ({ op, list: list.sort((a, b) => rank(a.severity) - rank(b.severity)) }))
      .sort((a, b) => rank(a.list[0]!.severity) - rank(b.list[0]!.severity) || a.op.localeCompare(b.op));
  });
  const toggle = (s: Sev) => (hidden = hidden.includes(s) ? hidden.filter((x) => x !== s) : [...hidden, s]);
</script>

{#if !changes.length}
  <EmptyState title="No changes" text={emptyText} />
{:else}
  <div class="mb-3 flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Show severities">
    <span class="text-slate-500">Show:</span>
    {#each present as s (s)}
      <button class="chip border {hidden.includes(s) ? 'border-slate-300 bg-white text-slate-500 line-through' : `${SEVERITY[s].style} border-transparent`}"
        aria-pressed={!hidden.includes(s)} onclick={() => toggle(s)}>{SEVERITY[s].label} ({changes.filter((c) => c.severity === s).length})</button>
    {/each}
  </div>
  <div class="space-y-3" data-testid="change-list">
    {#each groups as g (g.op)}
      {@const k = splitKey(g.op || null)}
      <section class="card p-0" aria-label={g.op || "Document"}>
        <h3 class="flex items-center gap-2 border-b border-slate-100 px-4 py-2 font-mono text-sm">
          {#if g.op}<span class="font-semibold text-slate-700">{k.method}</span><span>{g.list[0]?.path ?? k.path}</span>{:else}<span class="font-sans text-slate-600">Whole document</span>{/if}
        </h3>
        <ul>
          {#each g.list as c, i (i)}
            <li class="flex flex-wrap items-start gap-x-3 gap-y-1 border-t border-slate-100 px-4 py-2.5 text-sm first:border-t-0" data-rule={c.rule}>
              <Severity value={c.severity} />
              <div class="min-w-0 flex-1">
                <p>{c.message}</p>
                <p class="mt-0.5 text-xs text-slate-500">
                  <a class="font-mono text-brand-700 hover:underline" href="/rules#{c.rule}">{c.rule}</a>
                  {#if c.location}<span class="ml-2 font-mono break-all">{c.location}</span>{/if}
                  {#if c.component}<span class="ml-2">via component <code>{c.component}</code></span>{/if}
                </p>
                {#if c.before !== undefined || c.after !== undefined}
                  <p class="mt-1 font-mono text-xs break-all text-slate-600">
                    {#if c.before !== undefined}<span class="rounded bg-red-50 px-1">− {show(c.before)}</span>{/if}
                    {#if c.after !== undefined}<span class="ml-1 rounded bg-emerald-50 px-1">+ {show(c.after)}</span>{/if}
                  </p>
                {/if}
              </div>
            </li>
          {/each}
        </ul>
      </section>
    {/each}
  </div>
{/if}
