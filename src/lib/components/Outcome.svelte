<script lang="ts">
  import type { Outcome } from "#lib/api/schemas.ts";
  import { OUTCOME } from "#lib/labels.ts";
  import Chip from "./Chip.svelte";

  let { value }: { value: Outcome } = $props();
</script>

<Chip look={OUTCOME[value]} {value} title={OUTCOME[value].help} />
