import { el } from '../state';

export interface ComboOption { value: string; label: string }
/** Typeahead: type to filter, arrow keys + Enter to choose, empty and loading states. */
export class Combobox {
  readonly el: HTMLElement;
  constructor(o: { placeholder: string; options: (q: string) => ComboOption[]; onPick: (value: string, label: string) => void; value?: string }) {
    this.el = el('div');
    this.el.style.position = 'relative';
    const input = el('input', 'ui-input');
    input.placeholder = o.placeholder; input.value = o.value ?? '';
    input.setAttribute('role', 'combobox'); input.setAttribute('aria-expanded', 'false'); input.style.width = '100%';
    const list = el('div', 'ui-menu'); list.style.cssText = 'position:static;margin-top:4px;display:none;box-shadow:none;max-height:180px';
    let sel = 0, opts: ComboOption[] = [];
    const draw = () => {
      list.innerHTML = '';
      list.style.display = 'block';
      if (!opts.length) { list.appendChild(el('div', 'ui-menu-label', 'No matches')); return; }
      opts.forEach((opt, i) => {
        const row = el('div', `ui-menu-item${i === sel ? ' active' : ''}`, opt.label);
        row.onmousedown = (e) => { e.preventDefault(); pick(i); };
        list.appendChild(row);
      });
    };
    const pick = (i: number) => { const x = opts[i]; if (!x) return; input.value = x.label; list.style.display = 'none'; input.setAttribute('aria-expanded', 'false'); o.onPick(x.value, x.label); };
    input.oninput = () => { opts = o.options(input.value); sel = 0; input.setAttribute('aria-expanded', 'true'); draw(); };
    input.onfocus = () => input.oninput!(new Event('input') as InputEvent);
    input.onkeydown = (e) => {
      if (e.key === 'ArrowDown') { sel = Math.min(opts.length - 1, sel + 1); draw(); e.preventDefault(); }
      else if (e.key === 'ArrowUp') { sel = Math.max(0, sel - 1); draw(); e.preventDefault(); }
      else if (e.key === 'Enter') { pick(sel); e.preventDefault(); }
      else if (e.key === 'Escape' && list.style.display !== 'none') { list.style.display = 'none'; e.stopPropagation(); }
    };
    this.el.append(input, list);
  }
}
