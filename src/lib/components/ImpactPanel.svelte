<script lang="ts">
  import type { Impact } from "#lib/api/schemas.ts";
  import { plural, splitKey } from "#lib/format.ts";
  import Severity from "./Severity.svelte";

  let { impact }: { impact: Impact | null } = $props();
</script>

<section aria-labelledby="impact-title" data-testid="impact">
  <h2 id="impact-title" class="mb-2 text-base font-semibold">Impact</h2>
  {#if !impact || (!impact.direct.length && !impact.indirect.length)}
    <p class="text-sm text-slate-600" data-testid="no-impact">No declared consumer is affected by these changes. Undeclared callers are not visible to TraceMap.</p>
  {:else}
    <div class="grid gap-4 lg:grid-cols-2">
      <div class="card">
        <h3 class="text-sm font-semibold">Directly affected <span class="font-normal text-slate-500">({impact.direct.length})</span></h3>
        <p class="mb-2 text-xs text-slate-500">Declared a dependency on a changed operation, or on the whole API.</p>
        <ul class="space-y-2" data-testid="direct">
          {#each impact.direct as d (d.service.id)}
            <li class="rounded-lg border border-slate-200 p-2.5 text-sm">
              <div class="flex items-center justify-between gap-2">
                <a class="font-medium text-brand-700 hover:underline" href="/services/{d.service.id}">{d.service.name}</a>
                <Severity value={d.worst} />
              </div>
              <p class="mt-1 text-xs text-slate-500">{d.wholeApi ? "Depends on the whole API · " : ""}{plural(d.changes.length, "relevant change")}</p>
              <ul class="mt-1 space-y-0.5 font-mono text-xs text-slate-600">
                {#each [...new Set(d.changes.map((c) => c.operation))] as op (op ?? "")}
                  {@const k = splitKey(op)}
                  <li>{k.method} {k.path}</li>
                {/each}
              </ul>
            </li>
          {/each}
        </ul>
      </div>
      <div class="card">
        <h3 class="text-sm font-semibold">Indirectly affected <span class="font-normal text-slate-500">({impact.indirect.length})</span></h3>
        <p class="mb-2 text-xs text-slate-500">Depend on a directly affected service. The path shows why.</p>
        {#if impact.indirect.length}
          <ul class="space-y-2" data-testid="indirect">
            {#each impact.indirect as i (i.service.id)}
              <li class="rounded-lg border border-slate-200 p-2.5 text-sm">
                <div class="flex items-center justify-between gap-2">
                  <a class="font-medium text-brand-700 hover:underline" href="/services/{i.service.id}">{i.service.name}</a>
                  <span class="text-xs text-slate-500">through {i.through.name}</span>
                </div>
                <ol class="mt-1 flex flex-wrap items-center gap-1 text-xs" aria-label="Dependency path">
                  {#each i.path as p, idx (idx)}
                    <li class="flex items-center gap-1">{#if idx > 0}<span aria-hidden="true" class="text-slate-400">→</span>{/if}<span class="rounded bg-slate-100 px-1.5 py-0.5 font-mono">{p.name}</span></li>
                  {/each}
                </ol>
              </li>
            {/each}
          </ul>
        {:else}
          <p class="text-sm text-slate-600">None.</p>
        {/if}
      </div>
    </div>
    {#if impact.truncated}
      <p class="mt-2 text-xs text-amber-800" role="note">The dependency search stopped at its depth or size limit; there may be more indirect consumers.</p>
    {/if}
  {/if}
</section>
