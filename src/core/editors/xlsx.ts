import ExcelJS from 'exceljs';

/** Per-cell look, kept in the xlsx. Colours are #rrggbb; `nf` is an Excel number format such as `$#,##0.00`, `0.00%` or `0.0`. */
export interface CellFmt { b?: 1; i?: 1; u?: 1; s?: 1; color?: string; fill?: string; h?: 'left' | 'center' | 'right'; v?: 'top' | 'middle' | 'bottom'; wrap?: 1; bd?: 1; nf?: string; size?: number }
export type SheetFmt = Record<string, CellFmt>; // key "row,col", zero-based
export type Sheets = { name: string; rows: string[][]; fmt?: SheetFmt }[];

/** Displays a raw cell value through an Excel number format (currency, percent, fixed decimals). Anything else is shown as is. */
export function formatValue(v: string, nf?: string): string {
  if (!nf || v === '' || !/^-?\d+(\.\d+)?$/.test(v)) return v;
  const dec = (nf.split('.')[1] ?? '').replace(/[^0]/g, '').length;
  const pct = nf.includes('%');
  const n = Number(v) * (pct ? 100 : 1);
  const body = Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec, useGrouping: nf.includes(',') });
  return `${n < 0 ? '-' : ''}${nf.includes('$') ? '$' : ''}${body}${pct ? '%' : ''}`;
}

const hex = (c?: Partial<ExcelJS.Color>): string | undefined => (c?.argb && c.argb.length === 8 ? `#${c.argb.slice(2).toLowerCase()}` : undefined);
const argb = (h: string) => `FF${h.slice(1).toUpperCase()}`;

function readFmt(c: ExcelJS.Cell): CellFmt | undefined {
  const f: CellFmt = {};
  const font = c.font;
  if (font?.bold) f.b = 1; if (font?.italic) f.i = 1; if (font?.underline) f.u = 1; if (font?.strike) f.s = 1;
  const col = hex(font?.color); if (col && col !== '#000000') f.color = col;
  if (font?.size && font.size !== 11) f.size = font.size;
  const fill = c.fill?.type === 'pattern' ? hex(c.fill.fgColor) : undefined; if (fill) f.fill = fill;
  const a = c.alignment;
  if (a?.horizontal === 'left' || a?.horizontal === 'center' || a?.horizontal === 'right') f.h = a.horizontal;
  if (a?.vertical === 'top' || a?.vertical === 'middle' || a?.vertical === 'bottom') f.v = a.vertical;
  if (a?.wrapText) f.wrap = 1;
  const bd = c.border; if (bd?.top && bd.bottom && bd.left && bd.right) f.bd = 1;
  if (c.numFmt && c.numFmt !== 'General') f.nf = c.numFmt;
  return Object.keys(f).length ? f : undefined;
}

function writeFmt(c: ExcelJS.Cell, f: CellFmt): void {
  if (f.b || f.i || f.u || f.s || f.color || f.size) c.font = { bold: !!f.b, italic: !!f.i, underline: !!f.u, strike: !!f.s, ...(f.color ? { color: { argb: argb(f.color) } } : {}), ...(f.size ? { size: f.size } : {}) };
  if (f.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: argb(f.fill) } };
  if (f.h || f.v || f.wrap) c.alignment = { horizontal: f.h, vertical: f.v, wrapText: !!f.wrap };
  if (f.bd) { const e = { style: 'thin' as const }; c.border = { top: e, bottom: e, left: e, right: e }; }
  if (f.nf) c.numFmt = f.nf;
}

const text = (v: ExcelJS.CellValue): string => {
  if (v === null || v === undefined) return '';
  if (typeof v === 'object') {
    if ('result' in v) return text(v.result as ExcelJS.CellValue);
    if ('richText' in v) return v.richText.map((r) => r.text).join('');
    if ('text' in v) return String(v.text);
    if (v instanceof Date) return v.toISOString().slice(0, 10);
    if ('error' in v) return String(v.error);
  }
  return String(v);
};

export async function readWorkbook(bytes: Uint8Array): Promise<Sheets> {
  const wb = new ExcelJS.Workbook();
  try {
    await wb.xlsx.load(Buffer.from(bytes) as any);
  } catch (e) {
    throw new Error(`Not a valid xlsx workbook: ${(e as Error).message}`);
  }
  return wb.worksheets.map((ws) => {
    const rows: string[][] = [];
    const fmt: SheetFmt = {};
    ws.eachRow({ includeEmpty: true }, (row, n) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (c, col) => { cells[col - 1] = text(c.value); const f = readFmt(c); if (f) fmt[`${n - 1},${col - 1}`] = f; });
      rows[n - 1] = Array.from(cells, (c) => c ?? '');
    });
    return { name: ws.name, rows: rows.length ? Array.from(rows, (r) => r ?? []) : [[]], ...(Object.keys(fmt).length ? { fmt } : {}) };
  });
}

// Plain numbers only: no leading zeros (ids, zip codes) and at most 15 significant digits (exact in a double).
const NUMERIC = /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,14})?$/;

/** Writes values and cell formatting: numeric-looking cells become numbers. Formulas of an existing file are not preserved. */
export async function writeWorkbook(sheets: Sheets): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name || 'Sheet');
    s.rows.forEach((r, ri) => r.forEach((v, ci) => {
      if (v !== '') ws.getCell(ri + 1, ci + 1).value = NUMERIC.test(v) ? Number(v) : v;
    }));
    for (const [k, f] of Object.entries(s.fmt ?? {})) { const [r, c] = k.split(',').map(Number); writeFmt(ws.getCell(r + 1, c + 1), f); }
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
