import * as vscode from 'vscode';
import { basename } from 'path';
import { readWorkbook, Sheets, writeWorkbook } from '../core/editors/xlsx';
import { panelHtml } from './panelEditorProvider';
import type { PanelToHost, PanelToWebview } from '../shared/panelMessages';

class XlsxDocument implements vscode.CustomDocument {
  readonly panels = new Set<vscode.WebviewPanel>();
  constructor(readonly uri: vscode.Uri, public sheets: Sheets) {}
  dispose(): void { this.panels.clear(); }
}

/** Spreadsheet editor for .xlsx (values and cell formatting; see writeWorkbook). Supports undo/redo, save, save as, revert and backup. */
export class XlsxEditorProvider implements vscode.CustomEditorProvider<XlsxDocument> {
  private readonly changed = new vscode.EventEmitter<vscode.CustomDocumentEditEvent<XlsxDocument>>();
  readonly onDidChangeCustomDocument = this.changed.event;

  constructor(private readonly context: vscode.ExtensionContext) {}

  async openCustomDocument(uri: vscode.Uri, ctx: vscode.CustomDocumentOpenContext): Promise<XlsxDocument> {
    if (ctx.backupId) {
      const json = new TextDecoder().decode(await vscode.workspace.fs.readFile(vscode.Uri.parse(ctx.backupId)));
      try { return new XlsxDocument(uri, JSON.parse(json)); } catch { /* corrupt backup: fall back to the file on disk */ }
    }
    return new XlsxDocument(uri, await readWorkbook(await vscode.workspace.fs.readFile(uri)));
  }

  async resolveCustomEditor(doc: XlsxDocument, panel: vscode.WebviewPanel): Promise<void> {
    const webview = panel.webview;
    webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'dist')] };
    webview.html = panelHtml(webview, this.context.extensionUri);
    doc.panels.add(panel);
    panel.onDidDispose(() => doc.panels.delete(panel));
    webview.onDidReceiveMessage((m: PanelToHost) => {
      if (m.type === 'PANEL_READY') return this.push(doc, panel);
      if (m.type !== 'PANEL_CHANGE') return;
      const before = doc.sheets;
      const after = JSON.parse(m.text) as Sheets;
      doc.sheets = after;
      this.changed.fire({
        document: doc,
        label: 'Edit cell',
        undo: () => { doc.sheets = before; this.pushAll(doc); },
        redo: () => { doc.sheets = after; this.pushAll(doc); },
      });
    });
  }

  private push(doc: XlsxDocument, panel: vscode.WebviewPanel): void {
    const m: PanelToWebview = { type: 'PANEL_LOAD', kind: 'xlsx', fileName: basename(doc.uri.fsPath), text: JSON.stringify(doc.sheets) };
    void panel.webview.postMessage(m);
  }
  private pushAll(doc: XlsxDocument): void { doc.panels.forEach((p) => this.push(doc, p)); }

  private warned = false;
  private async noteLossyOnce(): Promise<void> {
    if (this.warned) return;
    this.warned = true;
    void vscode.window.showInformationMessage('Flow keeps cell values and basic formatting; formulas, charts and images in the original file are not kept.');
  }

  async saveCustomDocument(doc: XlsxDocument): Promise<void> {
    await this.noteLossyOnce();
    await vscode.workspace.fs.writeFile(doc.uri, await writeWorkbook(doc.sheets));
  }
  async saveCustomDocumentAs(doc: XlsxDocument, dest: vscode.Uri): Promise<void> {
    await vscode.workspace.fs.writeFile(dest, await writeWorkbook(doc.sheets));
  }
  async revertCustomDocument(doc: XlsxDocument): Promise<void> {
    doc.sheets = await readWorkbook(await vscode.workspace.fs.readFile(doc.uri));
    this.pushAll(doc);
  }
  async backupCustomDocument(doc: XlsxDocument, ctx: vscode.CustomDocumentBackupContext): Promise<vscode.CustomDocumentBackup> {
    await vscode.workspace.fs.writeFile(ctx.destination, new TextEncoder().encode(JSON.stringify(doc.sheets)));
    return { id: ctx.destination.toString(), delete: async () => { try { await vscode.workspace.fs.delete(ctx.destination); } catch { /* already gone */ } } };
  }
}
