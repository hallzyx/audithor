// Minimal DOM builder for the SVG visualization modules (graph, charts).
// Always textContent / setAttribute: never innerHTML with data.

type Kid = Node | string | number | null | undefined | false | Kid[];

/** el('a', {href, class}, 'text', otherNode) */
export function el(tag: string, attrs: Record<string, any> | null = {}, ...kids: Kid[]): any {
  const n = document.createElementNS(tag === 'svg' || tag === 'use' ? 'http://www.w3.org/2000/svg' : 'http://www.w3.org/1999/xhtml', tag);
  for (const [k, v] of Object.entries(attrs || {})) {
    if (v === null || v === undefined || v === false) continue;
    if (k === 'class') n.setAttribute('class', v);
    else if (k === 'text') n.textContent = v;
    else if (k.startsWith('on') && typeof v === 'function') n.addEventListener(k.slice(2), v);
    else n.setAttribute(k, v === true ? '' : String(v));
  }
  for (const k of (kids as any[]).flat(Infinity)) if (k !== null && k !== undefined && k !== false) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return n;
}

/** Brand-sprite icon as an SVG node. */
export function icon(name: string, cls = 'aud-icon'): any {
  const s = el('svg', { class: cls, 'aria-hidden': 'true', focusable: 'false' });
  s.append(el('use', { href: `#aud-i-${name}` }));
  return s;
}

const NS = 'http://www.w3.org/2000/svg';
/** Creates an SVG element with attributes and child nodes. */
export function svg(tag: string, attrs: Record<string, any> = {}, ...kids: Kid[]): any {
  const n = document.createElementNS(NS, tag);
  for (const [k, v] of Object.entries(attrs)) if (v !== null && v !== undefined && v !== false) n.setAttribute(k, String(v));
  for (const k of (kids as any[]).flat(Infinity)) if (k != null && k !== false) n.append(k instanceof Node ? k : document.createTextNode(String(k)));
  return n;
}
