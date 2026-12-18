import * as vscode from 'vscode';
import { randomBytes } from 'crypto';
import { basename, extname } from 'path';
import { PanelKind, PanelToHost, PanelToWebview } from '../shared/panelMessages';
import { renderDiagramText } from './diagramTools';
import { minimalEdit } from './minimalEdit';
import { classify } from '../core/files/kind';

export function panelHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  const nonce = randomBytes(16).toString('base64');
  const uri = (f: string) => webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'dist', f));
  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; img-src ${webview.cspSource} data: blob:; media-src blob: data:; font-src ${webview.cspSource} data:; script-src 'nonce-${nonce}'; worker-src ${webview.cspSource} blob:; connect-src ${webview.cspSource};">
<link rel="stylesheet" href="${uri('panel-base.css')}"><link rel="stylesheet" href="${uri('panel.css')}"></head><body><div id="root"></div><script nonce="${nonce}" src="${uri('panel.js')}"></script></body></html>`;
}

export class PanelEditorProvider implements vscode.CustomTextEditorProvider {
  constructor(private readonly context: vscode.ExtensionContext, private readonly kind: PanelKind) {}

  async resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): Promise<void> {
    const webview = panel.webview;
    webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'dist')] };
    const nonce = randomBytes(16).toString('base64');
    const uri = (f: string) => webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'dist', f));
    webview.html = `<!DOCTYPE html><html><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; img-src ${webview.cspSource} data:; font-src ${webview.cspSource} data:; script-src 'nonce-${nonce}';">
<link rel="stylesheet" href="${uri('panel-base.css')}"><link rel="stylesheet" href="${uri('panel.css')}"></head><body><div id="root"></div><script nonce="${nonce}" src="${uri('panel.js')}"></script></body></html>`;

    let echo: string | undefined;
    let seq = 0;
    const send = async () => {
      const mine = ++seq;
      const text = document.getText();
      const m: PanelToWebview = { type: 'PANEL_LOAD', kind: this.kind, fileName: basename(document.fileName), text };
      if (this.kind === 'diagram') m.rendered = await this.render(document.fileName, text);
      if (mine === seq) void webview.postMessage(m); // a newer edit superseded this render
    };

    const subs = [
      webview.onDidReceiveMessage(async (m: PanelToHost) => {
        if (m.type === 'PANEL_READY') return send();
        if (m.type !== 'PANEL_CHANGE') return;
        const edit = minimalEdit(document.getText(), m.text);
        if (!edit) return;
        echo = m.text;
        const we = new vscode.WorkspaceEdit();
        we.replace(document.uri, new vscode.Range(document.positionAt(edit.start), document.positionAt(edit.end)), edit.text);
        await vscode.workspace.applyEdit(we);
      }),
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.toString() !== document.uri.toString() || e.contentChanges.length === 0) return;
        if (document.getText() === echo) { echo = undefined; if (this.kind !== 'diagram') return; }
        void send();
      }),
    ];
    panel.onDidDispose(() => subs.forEach((s) => s.dispose()));
  }

  private render(file: string, text: string) {
    return renderDiagramText(extname(file).toLowerCase() === '.d2' ? 'd2' : 'dot', text);
  }
}

const MAX_PREVIEW = 64 * 1024 * 1024;
const MAX_PDF = 150 * 1024 * 1024;

/** Read-only viewer for PDFs and every other file type (images, media, Word, archives, text, hex). */
export class FileEditorProvider implements vscode.CustomReadonlyEditorProvider {
  constructor(private readonly context: vscode.ExtensionContext) {}

  openCustomDocument(uri: vscode.Uri): vscode.CustomDocument {
    return { uri, dispose() {} };
  }

  async resolveCustomEditor(doc: vscode.CustomDocument, panel: vscode.WebviewPanel): Promise<void> {
    const webview = panel.webview;
    webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'dist')] };
    webview.html = panelHtml(webview, this.context.extensionUri);
    const name = basename(doc.uri.fsPath);
    webview.onDidReceiveMessage(async (m: PanelToHost) => {
      if (m.type === 'PANEL_ACTION') return this.action(doc.uri, m.action);
      if (m.type !== 'PANEL_READY') return;
      try {
        const stat = await vscode.workspace.fs.stat(doc.uri);
        let bytes = stat.size > MAX_PDF ? new Uint8Array() : await vscode.workspace.fs.readFile(doc.uri);
        const kind = classify(name, stat.size > MAX_PDF ? new Uint8Array([0]) : bytes.subarray(0, 8192));
        const tooBig = stat.size > (kind === 'pdf' ? MAX_PDF : MAX_PREVIEW);
        if (tooBig) bytes = new Uint8Array();
        const file = { kind, name, size: stat.size, modified: stat.mtime, tooBig };
        const msg: PanelToWebview = {
          type: 'PANEL_LOAD', kind: kind === 'pdf' && !tooBig ? 'pdf' : 'file', fileName: name, text: '', file,
          data: Buffer.from(bytes).toString('base64'),
          workerUri: webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'pdf.worker.js')).toString(),
          preRenderPages: vscode.workspace.getConfiguration('flowEditor').get<number>('pdf.preRenderPages', 3),
        };
        void webview.postMessage(msg);
      } catch (e) { void vscode.window.showErrorMessage(`Flowmark: could not read ${name}: ${e instanceof Error ? e.message : String(e)}`); }
    });
  }

  private async action(uri: vscode.Uri, action: 'openExternal' | 'saveCopy' | 'reveal' | 'openText'): Promise<void> {
    if (action === 'openExternal') void vscode.env.openExternal(uri);
    else if (action === 'reveal') void vscode.commands.executeCommand('revealFileInOS', uri);
    else if (action === 'openText') void vscode.commands.executeCommand('vscode.openWith', uri, 'default');
    else {
      const dest = await vscode.window.showSaveDialog({ defaultUri: uri, title: 'Save a copy' });
      if (!dest) return;
      try { await vscode.workspace.fs.copy(uri, dest, { overwrite: true }); void vscode.window.showInformationMessage(`Saved ${basename(dest.fsPath)}`); } catch (e) { void vscode.window.showErrorMessage(`Could not save a copy: ${e instanceof Error ? e.message : String(e)}`); }
    }
  }
}

/** Kept for existing imports. */
export { FileEditorProvider as PdfEditorProvider };
