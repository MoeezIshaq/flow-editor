export function parseDelimited(text: string, sep = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [], cell = '', quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; }
      else if (c === '"') quoted = false;
      else cell += c;
    } else if (c === '"') quoted = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(cell); rows.push(row); row = []; cell = '';
    } else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

export function csvToMarkdownTable(csv: string): string {
  const rows = parseDelimited(csv);
  if (!rows.length) return '';
  const esc = (c: string) => c.replace(/\|/g, '\\|').replace(/\n/g, '<br>');
  const line = (r: string[]) => `| ${r.map(esc).join(' | ')} |`;
  return [line(rows[0]), line(rows[0].map(() => '---')), ...rows.slice(1).map(line)].join('\n') + '\n';
}

/** Clipboard text that is clearly tabular (>=2 lines, same column count >1, tabs or commas) as GFM; otherwise null. */
export function tabularToMarkdown(text: string): string | null {
  const lines = text.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n');
  if (lines.length < 2) return null;
  const sep = lines.every((l) => l.includes('\t')) ? '\t' : ',';
  const rows = parseDelimited(sep === '\t' ? lines.map((l) => l.replace(/,/g, '\u0001')).join('\n').replace(/\t/g, ',') : lines.join('\n'));
  const cols = rows[0]?.length ?? 0;
  if (cols < 2 || !rows.every((r) => r.length === cols)) return null;
  const fixed = rows.map((r) => r.map((c) => c.replace(/\u0001/g, ',')));
  return csvToMarkdownTable(fixed.map((r) => r.map((c) => (/[",\n]/.test(c) ? `"${c.replace(/"/g, '""')}"` : c)).join(',')).join('\n'));
}
