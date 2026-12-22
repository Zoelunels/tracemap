<script lang="ts">
  import type { Severity } from "#lib/api/schemas.ts";
  import { SEVERITY, SEVERITY_ORDER } from "#lib/labels.ts";

  let { counts }: { counts: Partial<Record<Severity, number>> | null } = $props();
</script>

{#if counts}
  <ul class="flex flex-wrap gap-2" aria-label="Changes by severity" data-testid="counts">
    {#each SEVERITY_ORDER as s (s)}
      <li class="chip {SEVERITY[s].style}" data-severity={s}><span aria-hidden="true">{SEVERITY[s].icon}</span>{counts[s] ?? 0} {SEVERITY[s].label.toLowerCase()}</li>
    {/each}
  </ul>
{/if}
