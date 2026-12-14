import ExcelJS from 'exceljs';

export type Sheets = { name: string; rows: string[][] }[];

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
    ws.eachRow({ includeEmpty: true }, (row, n) => {
      const cells: string[] = [];
      row.eachCell({ includeEmpty: true }, (c, col) => { cells[col - 1] = text(c.value); });
      rows[n - 1] = Array.from(cells, (c) => c ?? '');
    });
    return { name: ws.name, rows: rows.length ? Array.from(rows, (r) => r ?? []) : [[]] };
  });
}

// Plain numbers only: no leading zeros (ids, zip codes) and at most 15 significant digits (exact in a double).
const NUMERIC = /^-?(?:0|[1-9]\d{0,14})(?:\.\d{1,14})?$/;

/** Writes values only: numeric-looking cells become numbers. Formatting and formulas of an existing file are not preserved. */
export async function writeWorkbook(sheets: Sheets): Promise<Uint8Array> {
  const wb = new ExcelJS.Workbook();
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name || 'Sheet');
    s.rows.forEach((r, ri) => r.forEach((v, ci) => {
      if (v !== '') ws.getCell(ri + 1, ci + 1).value = NUMERIC.test(v) ? Number(v) : v;
    }));
  }
  return new Uint8Array(await wb.xlsx.writeBuffer());
}
