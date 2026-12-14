import { formatShortcut } from '../../shared/commands';
import { ic } from '../icons';
import { el, isMac } from '../state';
import { place, pushLayer } from './overlay';

export type MenuEntry =
  | { type?: 'item'; label: string; icon?: string; shortcut?: string; run?: () => void; danger?: boolean; checked?: boolean; radio?: boolean; disabled?: boolean; reason?: string; submenu?: MenuEntry[]; match?: number[] }
  | { type: 'sep' }
  | { type: 'label'; label: string };

export interface MenuOptions { className?: string; search?: { placeholder: string; source: (q: string) => MenuEntry[] }; onClose?: () => void; initialQuery?: string }
export interface OpenMenu { close(): void; el: HTMLElement }

export function labelWithMatches(label: string, idx: number[] = []): DocumentFragment {
  const f = document.createDocumentFragment();
  [...label].forEach((ch, i) => { if (idx.includes(i)) f.appendChild(el('mark', '', ch)); else f.appendChild(document.createTextNode(ch)); });
  return f;
}

/** Menu (toolbar menus, context menus, block menu, slash menu). Arrow keys, Enter and Escape; submenus open to the right. */
export function openMenu(at: HTMLElement | { x: number; y: number }, entries: MenuEntry[], opts: MenuOptions = {}): OpenMenu {
  const root = el('div', `ui-menu ${opts.className ?? ''}`.trim());
  root.setAttribute('role', 'menu');
  let active = -1;
  let child: OpenMenu | null = null;
  let current = entries;
  let items: HTMLElement[] = [];
  let release = () => {};
  const api: OpenMenu = { el: root, close() { child?.close(); release(); root.remove(); opts.onClose?.(); } };

  const input = opts.search ? el('input', 'ui-input') : null;
  const list = el('div', 'ui-menu-list');
  if (input) {
    input.placeholder = opts.search!.placeholder;
    input.setAttribute('aria-label', opts.search!.placeholder);
    input.style.cssText = 'width:100%;margin-bottom:4px';
    root.appendChild(input);
  }
  root.appendChild(list);

  const setActive = (i: number) => {
    items.forEach((x, k) => x.classList.toggle('active', k === i));
    active = i;
    items[i]?.scrollIntoView?.({ block: 'nearest' });
  };
  const choose = (i: number) => {
    const row = items[i] as (HTMLElement & { _e?: MenuEntry }) | undefined;
    const e = row?._e;
    if (!e || e.type === 'sep' || e.type === 'label' || e.disabled) return;
    if (e.submenu) { child?.close(); child = openMenu(row, e.submenu, { onClose: () => (child = null) }); return; }
    api.close();
    e.run?.();
  };

  const render = () => {
    list.innerHTML = '';
    items = [];
    for (const e of current) {
      if (e.type === 'sep') { list.appendChild(el('hr', 'ui-menu-sep')); continue; }
      if (e.type === 'label') { list.appendChild(el('div', 'ui-menu-label', e.label)); continue; }
      const row = el('div', 'ui-menu-item') as HTMLElement & { _e?: MenuEntry };
      row._e = e;
      row.setAttribute('role', e.radio ? 'menuitemradio' : 'menuitem');
      if (e.radio) row.setAttribute('aria-checked', String(!!e.checked));
      if (e.disabled) row.setAttribute('aria-disabled', 'true');
      if (e.danger) row.classList.add('danger');
      if (e.submenu) row.classList.add('ui-menu-submenu');
      if (e.reason) row.title = e.reason;
      row.innerHTML = e.icon ? ic(e.icon) : '<span class="codicon" style="width:16px"></span>';
      row.appendChild(labelWithMatches(e.label, e.match));
      if (e.shortcut) row.appendChild(el('span', 'ui-menu-shortcut', formatShortcut(e.shortcut, isMac)));
      const idx = items.length;
      row.onmouseenter = () => setActive(idx);
      row.onmousedown = (ev) => { ev.preventDefault(); choose(idx); };
      items.push(row);
      list.appendChild(row);
    }
    setActive(items.findIndex((x) => (x as any)._e?.checked) >= 0 && !opts.search ? items.findIndex((x) => (x as any)._e?.checked) : items.length ? 0 : -1);
  };

  root.onkeydown = (ev) => {
    if (ev.key === 'ArrowDown') { ev.preventDefault(); setActive((active + 1) % items.length); }
    else if (ev.key === 'ArrowUp') { ev.preventDefault(); setActive((active - 1 + items.length) % items.length); }
    else if (ev.key === 'Enter') { ev.preventDefault(); choose(active); }
    else if (ev.key === 'ArrowRight' && (items[active] as any)?._e?.submenu) { ev.preventDefault(); choose(active); }
  };
  if (input) input.oninput = () => { current = opts.search!.source(input.value); render(); };

  render();
  place(root, at);
  release = pushLayer({ el: root, close: api.close, anchor: 'getBoundingClientRect' in at ? at : undefined });
  root.tabIndex = -1;
  (input ?? root).focus({ preventScroll: true });
  if (input && opts.initialQuery) { input.value = opts.initialQuery; current = opts.search!.source(input.value); render(); }
  return api;
}
