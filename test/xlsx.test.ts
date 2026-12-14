/** @jest-environment node */
import { readWorkbook, writeWorkbook, Sheets } from '../src/core/editors/xlsx';

describe('xlsx model', () => {
  const sheets: Sheets = [
    { name: 'Data', rows: [['name', 'qty'], ['apple', '3'], ['pear', '4.5'], ['', 'text']] },
    { name: 'Empty', rows: [[]] },
  ];
  it('round-trips sheets, keeping numbers numeric and blanks blank', async () => {
    const bytes = await writeWorkbook(sheets);
    const back = await readWorkbook(bytes);
    expect(back.map((s) => s.name)).toEqual(['Data', 'Empty']);
    expect(back[0].rows).toEqual(sheets[0].rows);
  });
  it('writes numeric-looking cells as real numbers', async () => {
    const ExcelJS = require('exceljs');
    const wb = new ExcelJS.Workbook();
    await wb.xlsx.load(Buffer.from(await writeWorkbook(sheets)));
    expect(wb.getWorksheet('Data').getCell('B2').value).toBe(3);
    expect(wb.getWorksheet('Data').getCell('B3').value).toBe(4.5);
    expect(wb.getWorksheet('Data').getCell('A2').value).toBe('apple');
  });
  it('reads formula results as text', async () => {
    const ExcelJS = require('exceljs');
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('F');
    ws.getCell('A1').value = 2;
    ws.getCell('A2').value = { formula: 'A1*5', result: 10 };
    const bytes = new Uint8Array(await wb.xlsx.writeBuffer());
    expect((await readWorkbook(bytes))[0].rows).toEqual([['2'], ['10']]);
  });
  it('rejects a file that is not a workbook with a clear error', async () => {
    await expect(readWorkbook(new Uint8Array([1, 2, 3]))).rejects.toThrow(/xlsx|workbook|zip/i);
  });
});
