import { dump, load } from 'js-yaml';

export const STATUSES = ['Not started', 'In progress', 'Active', 'Done', 'Blocked', 'Paused', 'Draft', 'Archived', 'Open', 'Closed', 'Dropped'] as const;
export const CATEGORY_COLOURS = ['Red', 'Orange', 'Amber', 'Yellow', 'Lime', 'Green', 'Teal', 'Cyan', 'Sky', 'Blue', 'Indigo', 'Purple', 'Pink', 'Rose', 'Slate', 'Gray'] as const;

/** Status pill tint: Active/Open green, Done blue, Paused yellow, Archived/Closed muted, Dropped red. */
export const statusTone = (s: string): 'green' | 'blue' | 'yellow' | 'red' | 'muted' =>
  ({ Active: 'green', Open: 'green', Done: 'blue', Paused: 'yellow', Archived: 'muted', Closed: 'muted', Dropped: 'red', Blocked: 'red' } as Record<string, any>)[s] ?? 'muted';

export type Props = Record<string, unknown>;
export type Parsed = { ok: true; props: Props } | { ok: false; error: string };

export function parseProps(yaml: string): Parsed {
  if (!yaml.trim()) return { ok: true, props: {} };
  try {
    const v = load(yaml);
    return { ok: true, props: v && typeof v === 'object' && !Array.isArray(v) ? (v as Props) : {} };
  } catch (e) {
    return { ok: false, error: (e as Error).message.split('\n')[0] };
  }
}

const write = (p: Props): string => (Object.keys(p).length ? dump(p, { lineWidth: -1 }).trimEnd() : '');

export function setProp(yaml: string, key: string, value: unknown): string {
  const r = parseProps(yaml);
  return r.ok ? write({ ...r.props, [key]: value }) : yaml;
}
export function removeProp(yaml: string, key: string): string {
  const r = parseProps(yaml);
  if (!r.ok) return yaml;
  const { [key]: _gone, ...rest } = r.props;
  return write(rest);
}
const tagsOf = (p: Props): string[] => (Array.isArray(p.tags) ? p.tags.map(String) : p.tags ? [String(p.tags)] : []);
export function addTag(yaml: string, tag: string): string {
  const r = parseProps(yaml);
  return r.ok ? write({ ...r.props, tags: [...new Set([...tagsOf(r.props), tag])] }) : yaml;
}
export function removeTag(yaml: string, tag: string): string {
  const r = parseProps(yaml);
  if (!r.ok) return yaml;
  const tags = tagsOf(r.props).filter((t) => t !== tag);
  const { tags: _t, ...rest } = r.props;
  return write(tags.length ? { ...rest, tags } : rest);
}
export const previewText = (s: string, max = 60): string => (s.length > max ? `${s.slice(0, max)}…` : s);
