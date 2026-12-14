import { ic } from '../icons';
import { el } from '../state';
import { openPopoverAt } from './popover';

export const TEXT_COLOURS: { name: string; token: string; hex: string }[] = [
  { name: 'Gray', token: '--text-color-gray', hex: '#6F6E69' }, { name: 'Brown', token: '--text-color-brown', hex: '#8B5E3C' },
  { name: 'Orange', token: '--text-color-orange', hex: '#C2410C' }, { name: 'Yellow', token: '--text-color-yellow', hex: '#A16207' },
  { name: 'Green', token: '--text-color-green', hex: '#15803D' }, { name: 'Blue', token: '--text-color-blue', hex: '#1D4ED8' },
  { name: 'Purple', token: '--text-color-purple', hex: '#7E22CE' }, { name: 'Pink', token: '--text-color-pink', hex: '#BE185D' },
  { name: 'Red', token: '--text-color-red', hex: '#B91C1C' },
];

/** ColourSwatchGrid: a "no colour" swatch first, then 9 named swatches. Saved as the light-mode hex; dark mode re-maps the token for contrast. */
export function openColourGrid(anchor: HTMLElement, current: string | null, pick: (hex: string | null) => void): void {
  const grid = el('div', 'ui-swatch-grid');
  const none = el('button', 'ui-swatch');
  none.title = 'No colour'; none.setAttribute('aria-label', 'No colour'); none.innerHTML = ic('circle-slash');
  none.style.color = 'var(--color-fg-muted)';
  none.onmousedown = (e) => e.preventDefault(); // keep the editor selection
  none.onclick = () => { pick(null); pop.close(); };
  grid.appendChild(none);
  for (const c of TEXT_COLOURS) {
    const b = el('button', 'ui-swatch');
    b.title = c.name; b.setAttribute('aria-label', c.name);
    b.style.setProperty('--c', `var(${c.token})`);
    b.setAttribute('aria-pressed', String(current?.toLowerCase() === c.hex.toLowerCase()));
    b.onmousedown = (e) => e.preventDefault();
    b.onclick = () => { pick(c.hex); pop.close(); };
    grid.appendChild(b);
  }
  const pop = openPopoverAt(anchor, grid);
}
