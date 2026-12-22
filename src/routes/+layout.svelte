<script lang="ts">
  import "../app.css";
  import { goto } from "$app/navigation";
  import { page } from "$app/state";
  import { api } from "#lib/api/index.ts";
  import ErrorBanner from "#lib/components/ErrorBanner.svelte";
  import { ctx } from "#lib/context.svelte.ts";
  import { DEMO_NOTE } from "#lib/labels.ts";
  import type { Permission } from "#lib/permissions.ts";
  import { ROLE_LABEL } from "#lib/permissions.ts";
  import { session } from "#lib/session.svelte.ts";

  let { children } = $props();

  const PUBLIC = ["/login", "/register"];
  const NAV: { href: string; label: string; need?: Permission }[] = [
    { href: "/overview", label: "Overview" },
    { href: "/services", label: "Services" },
    { href: "/apis", label: "APIs" },
    { href: "/check", label: "Run a check" },
    { href: "/reports", label: "Reports" },
    { href: "/dependencies", label: "Dependencies" },
    { href: "/graph", label: "Dependency map" },
    { href: "/teams", label: "Teams" },
    { href: "/members", label: "Members" },
    { href: "/audit", label: "Audit log", need: "audit.read" },
    { href: "/rules", label: "Rule catalog" },
  ];
  const nav = $derived(NAV.filter((i) => !i.need || ctx.can(i.need)));

  const isPublic = $derived(PUBLIC.includes(page.url.pathname));

  $effect(() => {
    if (!session.token && !isPublic) {
      const next = page.url.pathname === "/" ? "" : `?next=${encodeURIComponent(page.url.pathname + page.url.search)}`;
      void goto(`/login${next}`);
    }
    if (session.token && !ctx.loaded && !ctx.loading && !ctx.error && !isPublic) void ctx.load();
  });

  async function logout() {
    // Revoke the session on the server first, so the token is useless even if it was copied.
    await api.auth.logout().catch(() => undefined);
    session.clear();
    ctx.reset();
    await goto("/login");
  }
  let navOpen = $state(false);
  const linkClass = (active: boolean) =>
    `block rounded-lg px-3 py-2 text-sm font-medium ${active ? "bg-brand-50 text-brand-800" : "text-slate-600 hover:bg-slate-100"}`;
</script>

{#if isPublic}
  {@render children()}
{:else if session.token}
  <div class="flex min-h-screen">
    <aside class="fixed inset-y-0 left-0 z-40 w-60 -translate-x-full overflow-y-auto border-r border-slate-200 bg-white transition md:translate-x-0 {navOpen ? 'translate-x-0' : ''}">
      <a href="/overview" class="flex items-center gap-2 px-5 py-4 text-lg font-semibold text-brand-800">
        <img src="/favicon.svg" alt="" class="h-7 w-7" /> TraceMap
      </a>
      <nav aria-label="Main" class="px-3 pb-28">
        <ul class="space-y-0.5">
          {#each nav as item (item.href)}
            {@const active = page.url.pathname === item.href || page.url.pathname.startsWith(`${item.href}/`)}
            <li><a href={item.href} onclick={() => (navOpen = false)} aria-current={active ? "page" : undefined} class={linkClass(active)}>{item.label}</a></li>
          {/each}
          <li class="mt-3 border-t border-slate-100 pt-3">
            <a href="/orgs" onclick={() => (navOpen = false)} aria-current={page.url.pathname === "/orgs" ? "page" : undefined} class={linkClass(page.url.pathname === "/orgs")}>Organizations</a>
          </li>
        </ul>
      </nav>
      <div class="fixed bottom-0 left-0 w-60 border-t border-slate-200 bg-white p-4 text-xs text-slate-500">
        <p class="truncate font-medium text-slate-700">{session.user?.name}</p>
        <p class="truncate" data-testid="role">{ctx.role ? ROLE_LABEL[ctx.role] : ""}</p>
        <button class="mt-2 text-brand-700 hover:underline" onclick={logout}>Sign out</button>
      </div>
    </aside>

    <div class="flex min-w-0 flex-1 flex-col md:pl-60">
      <header class="sticky top-0 z-30 flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white/95 px-4 py-2.5 backdrop-blur md:px-6">
        <button class="btn-ghost px-2 md:hidden" aria-label="Toggle navigation" aria-expanded={navOpen} onclick={() => (navOpen = !navOpen)}>☰</button>
        {#if ctx.list.length}
          <label class="flex items-center gap-2 text-sm">
            <span class="text-slate-500">Organization</span>
            <select class="input w-auto py-1.5" aria-label="Organization" value={ctx.id} onchange={(e) => ctx.select(e.currentTarget.value)}>
              {#each ctx.list as o (o.id)}<option value={o.id}>{o.name}</option>{/each}
            </select>
          </label>
        {/if}
        {#if ctx.org?.demo}
          <span class="chip ml-auto bg-amber-100 text-amber-900" title={DEMO_NOTE} data-testid="demo-badge">Synthetic demo data</span>
        {/if}
      </header>
      {#if ctx.org?.demo}
        <p class="border-b border-amber-200 bg-amber-50 px-6 py-1.5 text-xs text-amber-900">{DEMO_NOTE}</p>
      {/if}
      <main class="mx-auto w-full max-w-7xl flex-1 px-4 py-6 md:px-6">
        {#if ctx.error}
          <ErrorBanner error={ctx.error} retry={() => ctx.load()} />
        {:else}
          {@render children()}
        {/if}
      </main>
    </div>
  </div>
{/if}
