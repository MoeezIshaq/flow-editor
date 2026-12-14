import * as vscode from 'vscode';
import { execFile } from 'child_process';
import { existsSync } from 'fs';
import { mkdtemp, writeFile, rm } from 'fs/promises';
import { tmpdir } from 'os';
import { join, parse } from 'path';
import { promisify } from 'util';
import { htmlDocument, renderHtml } from '../core/export/htmlRenderer';
import type { ExportFormat } from '../shared/messages';

const run = promisify(execFile);

const CHROME_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
];

export function findChrome(configured: string, exists: (p: string) => boolean = existsSync): string | undefined {
  return configured && exists(configured) ? configured : CHROME_CANDIDATES.find(exists);
}

export async function exportDocument(
  docUri: vscode.Uri,
  format: ExportFormat,
  doc: unknown,
  diagrams: Record<string, string>,
  chromePath: string,
): Promise<void> {
  const base = parse(docUri.fsPath);
  const target = await vscode.window.showSaveDialog({
    defaultUri: vscode.Uri.file(join(base.dir, `${base.name}.${format}`)),
    filters: { [format.toUpperCase()]: [format] },
  });
  if (!target) return;
  const html = htmlDocument(base.name, renderHtml(doc as any, { diagrams }));

  if (format === 'html') {
    await writeFile(target.fsPath, html);
  } else if (format === 'pdf') {
    const chrome = findChrome(chromePath);
    if (!chrome) throw new Error('Chrome/Chromium not found. Set flowEditor.chromePath.');
    const dir = await mkdtemp(join(tmpdir(), 'flow-pdf-'));
    try {
      const src = join(dir, 'in.html');
      await writeFile(src, htmlDocument(base.name, renderHtml(doc as any, { diagrams }), vscode.Uri.file(base.dir + '/').toString()));
      await run(chrome, ['--headless=new', '--disable-gpu', '--no-pdf-header-footer', `--print-to-pdf=${target.fsPath}`, vscode.Uri.file(src).toString()], { timeout: 60_000 });
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  } else {
    const { default: HTMLtoDOCX } = await import('@turbodocx/html-to-docx');
    const buf = await HTMLtoDOCX(html, null, { table: { row: { cantSplit: true } }, footer: false, pageNumber: false });
    await writeFile(target.fsPath, Buffer.from(buf as ArrayBuffer));
  }
  void vscode.window.showInformationMessage(`Exported ${parse(target.fsPath).base}`);
}
