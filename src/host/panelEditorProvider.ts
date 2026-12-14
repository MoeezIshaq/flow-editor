import * as vscode from 'vscode';
import { execFile } from 'child_process';
import { randomBytes } from 'crypto';
import { basename, extname } from 'path';
import { PanelKind, PanelToHost, PanelToWebview } from '../shared/panelMessages';
import { runTool, Exec } from '../core/editors/externalTool';
import { minimalEdit } from './minimalEdit';

const exec: Exec = (cmd, args, o) =>
  new Promise((resolve, reject) => {
    const child = execFile(cmd, args, { timeout: o.timeoutMs, maxBuffer: o.maxBuffer }, (err, stdout, stderr) => {
      if (err) return reject(Object.assign(err, { stderr }));
      resolve({ stdout });
    });
    child.stdin?.end(o.input);
  });

/** Text-based file editors that share one webview bundle. */
export function panelHtml(webview: vscode.Webview, extensionUri: vscode.Uri): string {
  const nonce = randomBytes(16).toString('base64');
  const uri = (f: string) => webview.asWebviewUri(vscode.Uri.joinPath(extensionUri, 'dist', f));
  return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; img-src ${webview.cspSource} data:; font-src ${webview.cspSource} data:; script-src 'nonce-${nonce}'; connect-src ${webview.cspSource};">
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
        if (m.type === 'PANEL_OPEN') return;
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
    const cfg = vscode.workspace.getConfiguration('flowEditor');
    const ext = extname(file).toLowerCase();
    const isD2 = ext === '.d2';
    return runTool({
      exec,
      cmd: isD2 ? cfg.get<string>('tools.d2Path') || 'd2' : cfg.get<string>('tools.dotPath') || 'dot',
      args: isD2 ? ['-', '-'] : ['-Tsvg'],
      input: text,
      timeoutMs: 20_000,
      maxBytes: 20 * 1024 * 1024,
    });
  }
}
