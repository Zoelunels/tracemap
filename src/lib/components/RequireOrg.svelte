<script lang="ts">
  import type { Snippet } from "svelte";
  import Loading from "#lib/components/Loading.svelte";
  import { ctx } from "#lib/context.svelte.ts";

  let { children }: { children: Snippet } = $props();
</script>

{#if ctx.org}
  {@render children()}
{:else if ctx.loaded}
  <div class="card mx-auto max-w-lg text-center" data-testid="no-org">
    <h1 class="text-xl font-semibold">You are not in an organization yet</h1>
    <p class="mt-1 mb-4 text-sm text-slate-600">Create one for your services, or ask an owner or admin to add your account.</p>
    <a class="btn-primary" href="/orgs">Create an organization</a>
  </div>
{:else}
  <Loading rows={4} label="Loading your organizations" />
{/if}
