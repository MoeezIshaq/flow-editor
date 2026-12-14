import { el } from '../state';
import { place, pushLayer } from './overlay';

export interface Popover { close(): void; el: HTMLElement }

/** A popover anchored to an element or point. Closes on Escape or an outside press. */
export function openPopoverAt(at: HTMLElement | { x: number; y: number }, content: HTMLElement, cls = ''): Popover {
  const root = el('div', `ui-popover ${cls}`.trim());
  root.appendChild(content);
  place(root, at);
  let release = () => {};
  const api: Popover = { el: root, close() { release(); root.remove(); } };
  release = pushLayer({ el: root, close: api.close, anchor: 'getBoundingClientRect' in at ? at : undefined });
  return api;
}
