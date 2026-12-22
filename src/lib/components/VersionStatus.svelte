<script lang="ts">
  import type { VersionStatus } from "#lib/api/schemas.ts";
  import { VERSION_STATUS } from "#lib/labels.ts";
  import Chip from "./Chip.svelte";

  let { value }: { value: VersionStatus } = $props();
</script>

<Chip look={VERSION_STATUS[value]} {value} />
