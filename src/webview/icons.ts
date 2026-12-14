import { icon as gap, IconName } from '../shared/icons';

/** Codicons for chrome; SVG "gap" icons (names prefixed `gap:`) where codicons lacks a glyph. No emoji or Unicode glyphs as icons. */
export function ic(name: string, size = 16): string {
  if (name.startsWith('gap:')) return gap(name.slice(4) as IconName, size);
  return `<span class="codicon codicon-${name}" aria-hidden="true" style="font-size:${size}px"></span>`;
}
