import { icon } from '../shared/icons';

/** Small DOM helpers for the toolbar: icon buttons and dropdown menus. */
export type MenuItem = { label: string; run: () => void; hint?: string } | 'sep';

let openMenu: HTMLElement | null = null;
const closeMenu = () => { openMenu?.remove(); openMenu = null; };
document.addEventListener('mousedown', (e) => { if (openMenu && !(e.target as HTMLElement).closest('.menu, .has-menu')) closeMenu(); });

export function showMenu(anchor: HTMLElement, items: MenuItem[]): void {
  const wasOpen = openMenu?.dataset.owner === anchor.title;
  closeMenu();
  if (wasOpen) return;
  const m = document.createElement('div');
  m.className = 'menu';
  m.dataset.owner = anchor.title;
  for (const it of items) {
    if (it === 'sep') { m.appendChild(Object.assign(document.createElement('hr'))); continue; }
    const row = document.createElement('div');
    row.className = 'menu-item';
    row.textContent = it.label;
    if (it.hint) row.appendChild(Object.assign(document.createElement('span'), { textContent: it.hint, className: 'hint' }));
    row.onmousedown = (ev) => { ev.preventDefault(); closeMenu(); it.run(); };
    m.appendChild(row);
  }
  const r = anchor.getBoundingClientRect();
  m.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - 240))}px`;
  m.style.top = `${r.bottom + 2}px`;
  document.body.appendChild(m);
  openMenu = m;
}

export function button(label: string, title: string, run: (b: HTMLButtonElement) => void, opts: { menu?: boolean; cls?: string } = {}): HTMLButtonElement {
  const b = document.createElement('button');
  b.innerHTML = label + (opts.menu ? `<span class="caret">${icon('chevron', 10)}</span>` : '');
  b.title = title;
  b.className = `tb ${opts.menu ? 'has-menu' : ''} ${opts.cls ?? ''}`.trim();
  b.onmousedown = (ev) => ev.preventDefault();
  b.onclick = () => run(b);
  return b;
}

export const sep = () => Object.assign(document.createElement('span'), { className: 'tb-sep' });
