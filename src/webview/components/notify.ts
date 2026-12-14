import { ic } from '../icons';
import { $, el } from '../state';

export type Tone = 'success' | 'info' | 'warning' | 'error';
export interface Notice { tone: Tone; message: string; actions?: { label: string; run: () => void }[] }

const MAX_BANNERS = 3;
const SHORT_MS = 4000, LONG_MS = 10000;
let lastPill: { text: string; count: number; node: HTMLElement } | null = null;

/** Feedback shows where the user is looking: success/info = a pill (one at a time, pauses on hover, repeats show x2); warning/error = a banner until dismissed. */
export function notify(n: Notice): void {
  const host = $('feedback');
  if (!host) return;
  if (n.tone === 'success' || n.tone === 'info') return pill(host, n);
  const banners = host.querySelectorAll('.ui-banner');
  if (banners.length >= MAX_BANNERS) banners[0].remove();
  const b = el('div', `ui-banner ${n.tone === 'error' ? 'error' : ''}`);
  b.setAttribute('role', 'alert');
  b.innerHTML = ic(n.tone === 'error' ? 'error' : 'warning');
  b.appendChild(el('span', 'grow', n.message));
  for (const a of n.actions ?? []) { const btn = el('button', 'ui-button ghost', a.label); btn.onclick = () => { a.run(); b.remove(); }; b.appendChild(btn); }
  const x = el('button', 'ui-icon-button sm');
  x.title = 'Dismiss'; x.setAttribute('aria-label', 'Dismiss');
  x.innerHTML = ic('close');
  x.onclick = () => b.remove();
  b.appendChild(x);
  host.appendChild(b);
}

function pill(host: HTMLElement, n: Notice): void {
  if (lastPill && lastPill.node.isConnected && lastPill.text === n.message) {
    lastPill.count++;
    lastPill.node.textContent = `${n.message} ×${lastPill.count}`;
    return;
  }
  host.querySelectorAll('.ui-pill').forEach((p) => p.remove()); // one at a time
  const p = el('div', 'ui-pill');
  p.setAttribute('role', 'status');
  p.innerHTML = ic(n.tone === 'success' ? 'check' : 'info');
  p.appendChild(document.createTextNode(n.message));
  host.appendChild(p);
  lastPill = { text: n.message, count: 1, node: p };
  let timer = setTimeout(() => p.remove(), n.message.length > 60 ? LONG_MS : SHORT_MS);
  p.onmouseenter = () => clearTimeout(timer);
  p.onmouseleave = () => { timer = setTimeout(() => p.remove(), 1500); };
}
