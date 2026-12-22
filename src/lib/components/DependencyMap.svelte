<script lang="ts">
  import type { Graph } from "#lib/api/schemas.ts";
  import { layout } from "#lib/graph.ts";

  let { graph, focus = $bindable("") }: { graph: Graph; focus?: string } = $props();

  // One edge per consumer → provider pair (several APIs or operations collapse into one line).
  const pairs = $derived.by(() => {
    const m = new Map<string, { from: string; to: string; apis: Set<string>; deps: number; manifest: boolean }>();
    const apiName = new Map(graph.apis.map((a) => [a.id, a.name]));
    for (const e of graph.edges) {
      const k = `${e.consumerServiceId}>${e.providerServiceId}`;
      const cur = m.get(k) ?? { from: e.consumerServiceId, to: e.providerServiceId, apis: new Set(), deps: 0, manifest: false };
      cur.apis.add(apiName.get(e.apiId) ?? "?");
      cur.deps += e.dependencies;
      cur.manifest ||= e.sources.includes("manifest");
      m.set(k, cur);
    }
    return [...m.values()];
  });
  const L = $derived(layout(graph.services, pairs));
  const pos = $derived(new Map(L.nodes.map((n) => [n.id, n])));
  const related = $derived(
    focus ? new Set([focus, ...pairs.filter((p) => p.from === focus || p.to === focus).flatMap((p) => [p.from, p.to])]) : null,
  );
  const H = 36;
  /** Room above the boxes for edges that skip a column, and below for back edges (cycles). */
  const TOP = 64;
  const BOTTOM = 48;
  function path(from: string, to: string) {
    const a = pos.get(from)!;
    const b = pos.get(to)!;
    const span = a.level - b.level;
    const ax = a.x + L.nodeWidth / 2;
    const bx = b.x + L.nodeWidth / 2;
    if (span === 1 || (span > 1 && a.y !== b.y)) {
      // Neighbouring column (or a different row): a plain curve between the facing sides.
      const x1 = a.x + L.nodeWidth;
      const y1 = a.y + H / 2;
      const x2 = b.x;
      const y2 = b.y + H / 2;
      const mx = (x1 + x2) / 2;
      return `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
    }
    if (span > 1) {
      // Skips a column on the same row: arc over the boxes in between instead of running behind them.
      const top = Math.min(a.y, b.y) - 14 - Math.min(span, 4) * 10;
      return `M${ax},${a.y} C${ax},${top} ${bx},${top} ${bx},${b.y}`;
    }
    // Back edge or same column (part of a cycle): loop below both boxes.
    const low = Math.max(a.y, b.y) + H + 28;
    return `M${ax},${a.y + H} C${ax},${low} ${bx},${low} ${bx},${b.y + H}`;
  }
</script>

<div class="overflow-x-auto" data-testid="dependency-map">
  <svg width={L.width} height={L.height + TOP + BOTTOM} role="img" aria-label="Dependency map: arrows point from a consumer to the service whose API it calls">
    <defs>
      <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
        <path d="M0,0 L10,5 L0,10 z" fill="#64748b" />
      </marker>
    </defs>
    <g transform="translate(0,{TOP})">
    {#each pairs as p (p.from + p.to)}
      {@const dim = related && !(related.has(p.from) && related.has(p.to) && (p.from === focus || p.to === focus))}
      <path d={path(p.from, p.to)} fill="none" stroke={dim ? "#e2e8f0" : "#64748b"} stroke-width="2" stroke-dasharray={p.manifest ? "" : "5 4"} marker-end="url(#arrow)">
        <title>{pos.get(p.from)?.name} calls {pos.get(p.to)?.name} ({[...p.apis].join(", ")}; {p.deps} declared)</title>
      </path>
    {/each}
    {#each L.nodes as n (n.id)}
      {@const dim = related && !related.has(n.id)}
      <g transform="translate({n.x},{n.y})" class="cursor-pointer" role="button" tabindex="0" aria-pressed={focus === n.id}
        aria-label="{n.name}: highlight its dependencies" onclick={() => (focus = focus === n.id ? "" : n.id)}
        onkeydown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); focus = focus === n.id ? "" : n.id; } }}>
        <rect width={L.nodeWidth} height={H} rx="8" fill={focus === n.id ? "#f0fdfa" : "#ffffff"} stroke={focus === n.id ? "#0f766e" : dim ? "#e2e8f0" : "#94a3b8"} stroke-width={focus === n.id ? 2 : 1.5} />
        <text x={L.nodeWidth / 2} y={H / 2 + 4} text-anchor="middle" font-size="13" font-family="ui-monospace, monospace" fill={dim ? "#94a3b8" : "#0f172a"}>{n.name}</text>
      </g>
    {/each}
    </g>
  </svg>
  <p class="mt-1 text-xs text-slate-500">Arrows point from a consumer to the provider it calls. Solid: from a manifest; dashed: declared by hand. Select a service to highlight its neighbours.</p>
</div>
