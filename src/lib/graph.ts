/**
 * Layout for the dependency map: providers on the right, their consumers to the left. A service's column is the
 * length of its longest dependency chain (consumers of consumers sit further left). Cycles are cut where a DFS meets a
 * service already on its stack, so layout always terminates; the cut edge is still drawn.
 */
export interface GNode {
  id: string;
  name: string;
}
export interface GEdge {
  from: string; // consumer
  to: string; // provider
}
export interface Placed extends GNode {
  x: number;
  y: number;
  level: number;
}

export function levels(nodes: GNode[], edges: GEdge[]): Map<string, number> {
  const out = new Map<string, string[]>();
  for (const e of edges) if (e.from !== e.to) out.set(e.from, [...(out.get(e.from) ?? []), e.to]);
  const level = new Map<string, number>();
  const onStack = new Set<string>();
  const visit = (id: string): number => {
    const known = level.get(id);
    if (known !== undefined) return known;
    if (onStack.has(id)) return 0; // cycle: cut here
    onStack.add(id);
    let l = 0;
    for (const p of out.get(id) ?? []) l = Math.max(l, visit(p) + 1);
    onStack.delete(id);
    level.set(id, l);
    return l;
  };
  for (const n of [...nodes].sort((a, b) => a.name.localeCompare(b.name))) visit(n.id);
  return level;
}

export function layout(nodes: GNode[], edges: GEdge[], o = { colWidth: 180, rowHeight: 64, pad: 24, nodeWidth: 140 }) {
  const lv = levels(nodes, edges);
  const max = Math.max(0, ...lv.values());
  const cols = new Map<number, GNode[]>();
  for (const n of nodes) {
    const l = lv.get(n.id) ?? 0;
    cols.set(l, [...(cols.get(l) ?? []), n]);
  }
  const placed: Placed[] = [];
  let rows = 0;
  for (const [l, list] of cols) {
    list.sort((a, b) => a.name.localeCompare(b.name));
    rows = Math.max(rows, list.length);
    list.forEach((n, i) => {
      placed.push({ ...n, level: l, x: o.pad + (max - l) * o.colWidth, y: o.pad + i * o.rowHeight });
    });
  }
  return {
    nodes: placed,
    width: o.pad * 2 + max * o.colWidth + o.nodeWidth,
    height: o.pad * 2 + Math.max(0, rows - 1) * o.rowHeight + 36,
    nodeWidth: o.nodeWidth,
  };
}
