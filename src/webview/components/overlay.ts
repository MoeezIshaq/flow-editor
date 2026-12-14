/** Open popups, top-most last. Esc closes the top-most first; an outside press closes everything that does not contain the target. */
interface Layer { el: HTMLElement; close: () => void; anchor?: HTMLElement }
const stack: Layer[] = [];

export function pushLayer(l: Layer): () => void {
  stack.push(l);
  return () => { const i = stack.indexOf(l); if (i >= 0) stack.splice(i, 1); };
}
export const hasOpenLayer = () => stack.length > 0;
export const closeAllLayers = () => [...stack].reverse().forEach((l) => l.close());

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && stack.length) { e.preventDefault(); e.stopPropagation(); stack[stack.length - 1].close(); }
}, true);
document.addEventListener('mousedown', (e) => {
  const t = e.target as Node;
  for (const l of [...stack].reverse()) if (!l.el.contains(t) && !l.anchor?.contains(t)) l.close();
}, true);

/** Places `el` below (or above if it would overflow) the anchor or point, kept inside the viewport. */
export function place(el: HTMLElement, at: HTMLElement | { x: number; y: number }, side: 'below' | 'right' = 'below'): void {
  const r = 'getBoundingClientRect' in at ? at.getBoundingClientRect() : { left: at.x, right: at.x, top: at.y, bottom: at.y, width: 0, height: 0 };
  document.body.appendChild(el);
  const w = el.offsetWidth, h = el.offsetHeight;
  let left = side === 'right' ? r.right : r.left;
  let top = side === 'right' ? r.top : r.bottom + 2;
  if (left + w > window.innerWidth - 8) left = Math.max(8, (side === 'right' ? r.left - w : window.innerWidth - w - 8));
  if (top + h > window.innerHeight - 8) top = Math.max(8, side === 'right' ? window.innerHeight - h - 8 : r.top - h - 2);
  el.style.left = `${left}px`;
  el.style.top = `${top}px`;
}
