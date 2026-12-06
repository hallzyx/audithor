// Funds-flow graph (own SVG, no dependencies).
// Columns in the direction of the money: origins (up to 2-3 hops) → clients → agent.
// Edge thickness ∝ amount; color by class; cycles (the agent paying itself through another
// account) are drawn as a dashed red return arc: "the hammer always returns".
// Horizontal on desktop, vertical on narrow screens. Pan/zoom with pointer, wheel, pinch and buttons.
import { svg } from '../lib/dom';
import { t, fmtNum, fmtPct } from '../lib/i18n';

/** Graph node/edge (loose shape: built by buildGraph and consumed by renderGraph). */
export type GNode = any;
export type GEdge = any;

export function buildGraph(r: any, { max = 10 }: { max?: number } = {}): any {
  const A = r.subject.account;
  const sym = r.metrics.primaryAsset.symbol;
  const nodes = new Map<string, GNode>();
  const edges: GEdge[] = [];
  const add = (id, o) => {
    const n = nodes.get(id);
    if (!n) return nodes.set(id, { id, ...o }).get(id);
    n.depth = Math.max(n.depth ?? 0, o.depth ?? 0); // an already-present node keeps its class and role
    return n;
  };
  add(A, { kind: 'agent', cls: r.verdict.code, depth: 0 });
  const clients = [...r.clients].sort((a, b) => b.income - a.income);
  const shown = clients.slice(0, max);
  const rest = clients.slice(max);
  for (const c of shown) {
    add(c.account, { kind: 'client', cls: c.class, income: c.income, payments: c.payments, client: c, depth: 1 });
    edges.push({ from: c.account, to: A, amount: c.income, cls: c.class, kind: 'pay' });
    const p = c.path || [];
    if (c.class === 'circular' && p.length >= 3) {
      // [A, x1, …, C, A]: the agent funds the chain that pays it back
      const chain = p.slice(0, -1); // A … C
      for (let i = 1; i < chain.length - 1; i++) add(chain[i], { kind: 'upstream', cls: 'circular', depth: 1 + (chain.length - 1 - i) });
      for (let i = 0; i < chain.length - 1; i++) edges.push({ from: chain[i], to: chain[i + 1], cls: 'circular', kind: i === 0 ? 'return' : 'fund' });
    } else if (c.class === 'linked' && p.length >= 2) {
      // [owner, …, C]
      for (let i = 0; i < p.length - 1; i++) add(p[i], { kind: 'upstream', cls: 'linked', depth: 1 + (p.length - 1 - i) });
      for (let i = 0; i < p.length - 1; i++) edges.push({ from: p[i], to: p[i + 1], cls: 'linked', kind: 'fund' });
    }
  }
  if (rest.length) {
    const income = rest.reduce((s, c) => s + c.income, 0);
    add('more', { kind: 'more', cls: 'unanalyzed', income, count: rest.length, payments: rest.reduce((s, c) => s + c.payments, 0), depth: 1 });
    edges.push({ from: 'more', to: A, amount: income, cls: 'unanalyzed', kind: 'pay' });
  }
  for (const o of r.owners.detected) {
    const n = add(o.account, { kind: 'owner', cls: 'linked', depth: 2 });
    if (n.kind === 'upstream') n.kind = 'owner';
    n.owner = o;
    if (!edges.some((e) => e.from === o.account && e.to === A)) edges.push({ from: o.account, to: A, cls: 'linked', kind: 'capital' });
  }
  return { nodes: [...nodes.values()], edges, sym, agent: A, hidden: rest.length };
}

/** Draws the graph. opts: {vertical, interactive, onSelect(node), zoom} → {svg, zoomIn, zoomOut, reset} */
export function renderGraph(g: any, opts: any = {}): any {
  // Horizontal: money flows left to right; labels above each node; the return circuit
  // goes underneath (circular accounts are placed at the end of their column so the loop is short).
  // Vertical (mobile): flows top to bottom; labels on the right; the circuit goes down the left.
  const vertical = !!opts.vertical;
  const narrowGap = !!opts.narrow; // mobile: same left→right direction, closer columns and natural height
  const maxDepth = Math.max(...g.nodes.map((n) => n.depth));
  const cols = new Map<number, GNode[]>();
  for (const n of g.nodes) {
    const col = maxDepth - n.depth; // 0 = farthest origins, last = agent
    if (!cols.has(col)) cols.set(col, []);
    cols.get(col)!.push(n);
  }
  const hasReturn = g.edges.some((e) => e.kind === 'return');
  const maxRows = Math.max(...[...cols.values()].map((c) => c.length));
  const GAP_FLOW = vertical ? 170 : narrowGap ? 175 : 260;
  const GAP_CROSS = vertical ? 92 : 88;
  const PAD = narrowGap ? 56 : 70;
  const LOOP = hasReturn ? 90 : 0; // extra space for the return arc
  const LABEL = vertical ? 170 : 0; // space for labels on the right (vertical)
  const crossLen = Math.max(0, maxRows - 1) * GAP_CROSS;
  const circFirst = (a, b) => Number(a.cls === 'circular') - Number(b.cls === 'circular');
  for (const [col, list] of cols) {
    list.sort((a, b) => (vertical ? -circFirst(a, b) : circFirst(a, b)) || (b.income || 0) - (a.income || 0));
    const span = (list.length - 1) * GAP_CROSS;
    list.forEach((n, i) => {
      const f = PAD + 30 + col * GAP_FLOW;
      const c = PAD + (vertical ? LOOP : 20) + crossLen / 2 - span / 2 + i * GAP_CROSS;
      n.x = vertical ? c : f;
      n.y = vertical ? f : c;
    });
  }
  const W = vertical ? crossLen + PAD * 2 + LOOP + LABEL : maxDepth * GAP_FLOW + PAD * 2 + 60;
  const H = vertical ? maxDepth * GAP_FLOW + PAD * 2 + 60 : crossLen + PAD * 2 + 20 + LOOP;
  const byId = new Map<string, any>(g.nodes.map((n: any) => [n.id, n]));
  const maxAmt = Math.max(...g.edges.map((e) => e.amount || 0), 1e-12);
  const R = (n) => (n.kind === 'agent' ? 30 : n.kind === 'more' ? 14 : 9 + 9 * Math.sqrt((n.income || 0) / maxAmt));

  const root = svg('svg', { class: `graph ${vertical ? 'is-vertical' : ''}`, viewBox: `0 0 ${W} ${H}`, role: 'group', 'aria-label': t('graph.aria', { count: g.nodes.length - 1 }) });
  const defs = svg('defs');
  for (const c of ['third', 'linked', 'circular', 'unverified', 'unanalyzed']) {
    defs.append(svg('marker', { id: `arr-${c}`, viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 11, markerHeight: 11, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse', class: `mk-${c}` }, svg('path', { d: 'M0 0L10 5L0 10z' })));
  }
  defs.append(svg('marker', { id: 'arr-loop', viewBox: '0 0 10 10', refX: 8, refY: 5, markerWidth: 12, markerHeight: 12, markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse', class: 'mk-loop' }, svg('path', { d: 'M0 0L10 5L0 10z' })));
  root.append(defs);
  const world = svg('g', { class: 'graph__world' });
  root.append(world);
  const gEdges = svg('g', { class: 'graph__edges', 'aria-hidden': 'true' });
  const gNodes = svg('g', { class: 'graph__nodes' });
  world.append(gEdges, gNodes);

  // Arrival points spread over the destination's input side (avoids a "fan" onto a single point).
  const slot = new Map<string, any>();
  const incoming = new Map<string, GEdge[]>();
  for (const e of g.edges) if (e.kind !== 'return') (incoming.get(e.to) || incoming.set(e.to, []).get(e.to)!).push(e);
  for (const [to, list] of incoming) {
    const b = byId.get(to);
    list.sort((x, y) => (vertical ? byId.get(x.from).x - byId.get(y.from).x : byId.get(x.from).y - byId.get(y.from).y));
    const spread = Math.min(R(b) * 1.4, 10 * list.length);
    list.forEach((e, i) => slot.set(e, list.length === 1 ? 0 : -spread / 2 + (spread * i) / (list.length - 1)));
  }
  const mid = (p0, p1, p2, p3) => [(p0[0] + 3 * p1[0] + 3 * p2[0] + p3[0]) / 8, (p0[1] + 3 * p1[1] + 3 * p2[1] + p3[1]) / 8];
  for (const e of g.edges) {
    const a = byId.get(e.from);
    const b = byId.get(e.to);
    if (!a || !b) continue;
    const w = e.kind === 'pay' ? 2 + 7 * Math.sqrt((e.amount || 0) / maxAmt) : 2.5;
    let d;
    if (e.kind === 'return') {
      // from the agent backwards, around the outside of the diagram
      let p0, p1, p2, p3;
      if (vertical) {
        const cx = Math.min(a.x, b.x) - LOOP;
        p0 = [a.x - R(a) + 2, a.y + 6];
        p3 = [b.x - R(b) - 5, b.y];
        p1 = [cx, a.y + 6];
        p2 = [cx, b.y];
      } else {
        const cy = Math.max(a.y, b.y) + LOOP;
        p0 = [a.x - 10, a.y + 34];
        p3 = [b.x, b.y + R(b) + 5];
        p1 = [a.x - 10, cy];
        p2 = [b.x, cy];
      }
      d = `M${p0} C ${p1}, ${p2}, ${p3}`;
      gEdges.append(svg('path', { d, class: 'edge e-circular k-return', 'stroke-width': w, 'marker-end': 'url(#arr-loop)' }));
      const [lx, ly] = mid(p0, p1, p2, p3);
      gEdges.append(svg('text', { x: lx + (vertical ? -6 : 0), y: ly + (vertical ? 0 : 18), class: 'edge__label', 'text-anchor': vertical ? 'end' : 'middle' }, `↺ ${t('graph.returns')}`));
      continue;
    }
    const off = slot.get(e) || 0;
    const ra = R(a);
    const rb = R(b) + 6;
    if (vertical) {
      const y1 = a.y + ra;
      const y2 = b.y - (b.kind === 'agent' ? 40 : rb);
      const my = (y1 + y2) / 2;
      d = `M${a.x} ${y1} C ${a.x} ${my}, ${b.x + off} ${my}, ${b.x + off} ${y2}`;
    } else {
      const x1 = a.x + ra;
      const x2 = b.x - (b.kind === 'agent' ? 36 : rb);
      const mx = (x1 + x2) / 2;
      d = `M${x1} ${a.y} C ${mx} ${a.y}, ${mx} ${b.y + off}, ${x2} ${b.y + off}`;
    }
    gEdges.append(svg('path', { d, class: `edge e-${e.cls} k-${e.kind}`, 'stroke-width': w.toFixed(2), 'marker-end': `url(#arr-${e.cls})` }));
  }

  for (const n of g.nodes) {
    const r = R(n);
    const name = n.kind === 'more' ? t('graph.more', { count: n.count }) : n.id;
    const sub = n.kind === 'agent' ? t('graph.agent') : n.kind === 'owner' ? t('graph.owner') : n.kind === 'upstream' ? t('graph.source') : `${fmtNum(n.income, 4)} ${g.sym}`;
    const aria = n.kind === 'agent' ? t('graph.nodeAgent', { id: n.id, verdict: t(`verdict.${n.cls}.label`) }) : n.kind === 'more' ? t('graph.nodeMore', { count: n.count }) : t('graph.node', { id: n.id, cls: t(`class.${n.cls}`), role: sub });
    const node = svg('g', { class: `node n-${n.kind} c-${n.cls}`, transform: `translate(${n.x} ${n.y})`, tabindex: opts.interactive === false ? null : 0, role: opts.interactive === false ? null : 'button', 'aria-label': aria, 'data-id': n.id });
    if (n.kind === 'agent') {
      node.append(svg('path', { class: 'node__shape', d: 'M-26 34L-30 -6Q0 -52 30 -6L26 34Z' }), svg('path', { class: 'node__rune', d: 'M-6 18V-20M-6 -12L8 -2L-6 8' }));
    } else {
      node.append(svg('circle', { class: 'node__shape', r: r.toFixed(1) }));
      if (n.kind === 'owner') node.append(svg('path', { class: 'node__glyph', d: 'M-4 6V-6M-4 -4L4 0L-4 4' }));
    }
    const top = n.kind === 'agent' ? 40 : r;
    const [lx, ly, anchor] = vertical ? [(n.kind === 'agent' ? 38 : r + 8), -2, 'start'] : [0, -top - 24, 'middle'];
    node.append(svg('text', { class: 'node__label', x: lx, y: ly, 'text-anchor': anchor }, name), svg('text', { class: 'node__sub', x: lx, y: ly + 15, 'text-anchor': anchor }, sub));
    gNodes.append(node);
  }

  if (opts.onSelect && opts.interactive !== false) {
    gNodes.addEventListener('click', (e) => {
      const nd = e.target.closest('.node');
      if (nd && !root.dataset.dragged) opts.onSelect(byId.get(nd.dataset.id));
    });
    gNodes.addEventListener('keydown', (e) => {
      const nd = e.target.closest('.node');
      if (nd && (e.key === 'Enter' || e.key === ' ')) (e.preventDefault(), opts.onSelect(byId.get(nd.dataset.id)));
    });
  }
  const ctl = opts.zoom ? panZoom(root, W, H) : null;
  return { svg: root, width: W, height: H, ...ctl };
}

/** Pan/zoom by manipulating the viewBox. Wheel, drag, pinch and zoomIn/zoomOut/reset API. */
function panZoom(el, W, H) {
  let vb = { x: 0, y: 0, w: W, h: H };
  const set = () => el.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
  const zoomAt = (k, cx = vb.x + vb.w / 2, cy = vb.y + vb.h / 2) => {
    const nw = Math.min(W * 2, Math.max(W / 6, vb.w * k));
    const f = nw / vb.w;
    vb = { x: cx - (cx - vb.x) * f, y: cy - (cy - vb.y) * f, w: nw, h: vb.h * f };
    set();
  };
  const toWorld = (cx, cy) => {
    const r = el.getBoundingClientRect();
    const s = Math.max(vb.w / r.width, vb.h / r.height);
    const ox = (r.width * s - vb.w) / 2;
    const oy = (r.height * s - vb.h) / 2;
    return { x: vb.x - ox + (cx - r.left) * s, y: vb.y - oy + (cy - r.top) * s, s };
  };
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const p = toWorld(e.clientX, e.clientY);
    zoomAt(e.deltaY > 0 ? 1.15 : 1 / 1.15, p.x, p.y);
  }, { passive: false });
  const pts = new Map<string, any>();
  let last: any = null;
  let pinch: any = null;
  el.addEventListener('pointerdown', (e) => {
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    last = { x: e.clientX, y: e.clientY, moved: 0 };
    delete el.dataset.dragged;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      pinch = Math.hypot(a.x - b.x, a.y - b.y);
    }
  });
  el.addEventListener('pointermove', (e) => {
    if (!pts.has(e.pointerId)) return;
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.size === 2 && pinch) {
      const [a, b] = [...pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const p = toWorld((a.x + b.x) / 2, (a.y + b.y) / 2);
      zoomAt(pinch / d, p.x, p.y);
      pinch = d;
      return;
    }
    if (!last) return;
    const { s } = toWorld(e.clientX, e.clientY);
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    last.moved += Math.abs(dx) + Math.abs(dy);
    if (last.moved > 6) {
      el.dataset.dragged = '1';
      if (!el.hasPointerCapture(e.pointerId)) el.setPointerCapture(e.pointerId);
    }
    vb.x -= dx * s;
    vb.y -= dy * s;
    last.x = e.clientX;
    last.y = e.clientY;
    set();
  });
  const up = (e) => {
    pts.delete(e.pointerId);
    if (pts.size < 2) pinch = null;
    if (!pts.size) last = null;
    setTimeout(() => delete el.dataset.dragged, 0);
  };
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', up);
  return {
    zoomIn: () => zoomAt(1 / 1.3),
    zoomOut: () => zoomAt(1.3),
    reset: () => ((vb = { x: 0, y: 0, w: W, h: H }), set()),
  };
}

/** Equivalent text of the graph (for screen readers and as a hierarchical list on mobile). */
export function graphSummary(g: any): string {
  const pays = g.edges.filter((e) => e.kind === 'pay').length;
  const loops = g.edges.filter((e) => e.kind === 'return').length;
  return t('graph.summary', { count: pays, loops, loopsText: loops ? t('graph.loops', { count: loops }) : t('graph.noLoops') });
}
export { fmtPct };
