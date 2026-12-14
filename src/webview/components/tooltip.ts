import { formatShortcut } from '../../shared/commands';
import { el, isMac } from '../state';

let tip: HTMLElement | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
const hide = () => { clearTimeout(timer); tip?.remove(); tip = null; };

/** Tooltips show label + shortcut. Any element with data-tip (and optional data-shortcut) gets one. A disabled control says why. */
document.addEventListener('mouseover', (e) => {
  const t = (e.target as HTMLElement).closest?.('[data-tip]') as HTMLElement | null;
  if (!t) return hide();
  clearTimeout(timer);
  timer = setTimeout(() => {
    hide();
    tip = el('div', 'ui-tooltip', t.dataset.tip);
    if (t.dataset.shortcut) tip.appendChild(el('kbd', '', formatShortcut(t.dataset.shortcut, isMac)));
    document.body.appendChild(tip);
    const r = t.getBoundingClientRect();
    tip.style.left = `${Math.max(4, Math.min(r.left, window.innerWidth - tip.offsetWidth - 4))}px`;
    tip.style.top = `${r.bottom + 6}px`;
  }, 450);
});
document.addEventListener('mouseout', hide);
document.addEventListener('mousedown', hide);
