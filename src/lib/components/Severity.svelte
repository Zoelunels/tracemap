<script lang="ts">
  import type { Severity } from "#lib/api/schemas.ts";
  import { SEVERITY } from "#lib/labels.ts";
  import Chip from "./Chip.svelte";

  let { value }: { value: Severity } = $props();
</script>

<Chip look={SEVERITY[value]} {value} />
