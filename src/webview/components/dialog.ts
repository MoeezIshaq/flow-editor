import { ic } from '../icons';
import { el } from '../state';

export interface DialogButton { label: string; run?: () => boolean | void; disabled?: boolean }
export interface DialogSpec {
  title: string; size?: 'sm' | 'md' | 'lg';
  body: (root: HTMLElement) => void;
  /** Footer order: [Destructive] ... [Cancel] [Secondary] [Primary]. Exactly one primary, a specific verb, never "OK". */
  destructive?: DialogButton; secondary?: DialogButton; primary?: DialogButton; infoOnly?: boolean;
}
export interface OpenDialog { close(): void; el: HTMLDialogElement; setPrimaryEnabled(on: boolean): void }

/** Native <dialog>: focus trap, ARIA, Escape/Cancel/X close, and a backdrop click does nothing (it would lose input). */
export function openDialog(spec: DialogSpec): OpenDialog {
  const d = el('dialog', `ui-dialog ${spec.size ?? 'md'}`);
  d.setAttribute('aria-labelledby', 'dlg-title');
  const head = el('div', 'ui-dialog-head');
  head.appendChild(Object.assign(el('span', '', spec.title), { id: 'dlg-title' }));
  const x = el('button', 'ui-icon-button sm');
  x.title = 'Close'; x.setAttribute('aria-label', 'Close'); x.innerHTML = ic('close');
  head.appendChild(x);
  const body = el('div', 'ui-dialog-body');
  spec.body(body);
  const foot = el('div', 'ui-dialog-footer');
  const close = () => { if (typeof d.close === 'function') d.close(); d.remove(); };
  const btn = (b: DialogButton, cls: string) => {
    const e = el('button', `ui-button ${cls}`, b.label);
    e.disabled = !!b.disabled;
    e.onclick = () => { if (b.run?.() !== false) close(); };
    return e;
  };
  let primaryEl: HTMLButtonElement | null = null;
  if (spec.infoOnly) {
    foot.appendChild(el('span', 'spacer'));
    foot.appendChild(btn({ label: 'Close' }, 'primary'));
  } else {
    if (spec.destructive) foot.appendChild(btn(spec.destructive, 'danger'));
    foot.appendChild(el('span', 'spacer'));
    foot.appendChild(btn({ label: 'Cancel' }, 'ghost'));
    if (spec.secondary) foot.appendChild(btn(spec.secondary, ''));
    if (spec.primary) { primaryEl = btn(spec.primary, 'primary'); foot.appendChild(primaryEl); }
  }
  d.append(head, body, foot);
  x.onclick = close;
  d.addEventListener('cancel', (e) => { e.preventDefault(); close(); }); // Escape
  document.body.appendChild(d);
  if (typeof d.showModal === 'function') d.showModal(); else d.setAttribute('open', '');
  (body.querySelector('input, textarea, select') as HTMLElement | null)?.focus();
  return { close, el: d, setPrimaryEnabled: (on) => { if (primaryEl) primaryEl.disabled = !on; } };
}

/** Labelled form field. */
export function field(label: string, control: HTMLElement, hint?: string): HTMLElement {
  const f = el('div', 'ui-field');
  const l = el('label', '', label);
  f.append(l, control);
  if (hint) f.appendChild(el('span', 'ui-hint', hint));
  return f;
}
export function input(value = '', placeholder = ''): HTMLInputElement {
  const i = el('input', 'ui-input');
  i.value = value; i.placeholder = placeholder;
  return i;
}
