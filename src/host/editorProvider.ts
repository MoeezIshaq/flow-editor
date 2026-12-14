import * as vscode from 'vscode';
import { randomBytes } from 'crypto';
import { HostToWebview, ToHost, ToWebview } from '../shared/messages';
import { route } from './messageRouter';
import { minimalEdit } from './minimalEdit';
import { readSettings } from './extensionConfig';
import { PREFIX } from '../shared/settingsRegistry';

export class FlowEditorProvider implements vscode.CustomTextEditorProvider {
  static readonly viewType = 'flowEditor.markdown';

  constructor(private readonly context: vscode.ExtensionContext) {}

  async resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): Promise<void> {
    const webview = panel.webview;
    webview.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'dist')] };
    webview.html = this.html(webview);

    let lastFromWebview: string | undefined;
    const post = (m: ToWebview) => void webview.postMessage(m);

    const ctx = {
      getText: () => document.getText(),
      postUpdate: (markdown: string) => {
        post({ type: HostToWebview.SETTINGS_UPDATE, settings: readSettings() });
        post({ type: HostToWebview.UPDATE, markdown });
      },
      replaceText: async (next: string) => {
        const old = document.getText();
        const toLf = document.eol === vscode.EndOfLine.CRLF ? (t: string) => t.replace(/\r?\n/g, '\r\n') : (t: string) => t;
        const edit = minimalEdit(old, toLf(next));
        if (!edit) return;
        lastFromWebview = next;
        const we = new vscode.WorkspaceEdit();
        we.replace(document.uri, new vscode.Range(document.positionAt(edit.start), document.positionAt(edit.end)), edit.text);
        await vscode.workspace.applyEdit(we);
      },
    };

    const subs = [
      webview.onDidReceiveMessage((m: ToHost) => route(m, ctx)),
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.toString() !== document.uri.toString()) return;
        if (document.getText() === lastFromWebview || document.getText().replace(/\r\n/g, '\n') === lastFromWebview) return;
        ctx.postUpdate(document.getText());
      }),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration(PREFIX)) post({ type: HostToWebview.SETTINGS_UPDATE, settings: readSettings() });
      }),
      vscode.workspace.onDidSaveTextDocument((d) => {
        if (d.uri.toString() === document.uri.toString()) post({ type: HostToWebview.SAVED });
      }),
    ];
    panel.onDidDispose(() => subs.forEach((s) => s.dispose()));
  }

  private html(webview: vscode.Webview): string {
    const nonce = randomBytes(16).toString('base64');
    const script = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview.js'));
    const css = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview.css'));
    return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; img-src ${webview.cspSource} https: data:; font-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<link rel="stylesheet" href="${css}"></head>
<body><div id="toolbar"></div><div id="editor"></div><script nonce="${nonce}" src="${script}"></script></body></html>`;
  }
}
