import { parseDelimited } from '../paste';

export type Sheet = string[][];

export const parseTable = (text: string, sep: ',' | '\t'): Sheet => parseDelimited(text, sep);

export function serializeTable(rows: Sheet, sep: ',' | '\t'): string {
  const cell = (c: string) => (c.includes(sep) || /["\n\r]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c);
  return rows.map((r) => r.map(cell).join(sep)).join('\n') + '\n';
}
