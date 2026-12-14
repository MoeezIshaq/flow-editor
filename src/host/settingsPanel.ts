import * as vscode from 'vscode';
import { randomBytes } from 'crypto';
import { PREFIX, SETTINGS } from '../shared/settingsRegistry';
import type { SettingsToHost, SettingsToWebview } from '../shared/settingsPages';
import { readSettings } from './extensionConfig';
import { runDoctor } from './doctor';

let current: vscode.WebviewPanel | undefined;

/** Full-width settings editor tab: left nav of pages, search, auto-saving rows. */
export function showSettings(context: vscode.ExtensionContext): void {
  if (current) return void current.reveal();
  const panel = vscode.window.createWebviewPanel('flowEditor.settings', 'Flow Settings', vscode.ViewColumn.Active, { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist')] });
  current = panel;
  panel.onDidDispose(() => { current = undefined; });
  const w = panel.webview;
  const nonce = randomBytes(16).toString('base64');
  const u = (f: string) => w.asWebviewUri(vscode.Uri.joinPath(context.extensionUri, 'dist', f));
  w.html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${w.cspSource} 'unsafe-inline'; font-src ${w.cspSource}; script-src 'nonce-${nonce}';"><link rel="stylesheet" href="${u('webview.css')}"><link rel="stylesheet" href="${u('settings.css')}"></head><body><div id="root"></div><script nonce="${nonce}" src="${u('settings.js')}"></script></body></html>`;

  const post = (m: SettingsToWebview) => void w.postMessage(m);
  const state = () => {
    const cfg = vscode.workspace.getConfiguration(PREFIX);
    const values = readSettings() as unknown as Record<string, unknown>;
    const modified = Object.keys(SETTINGS).filter((k) => { const i = cfg.inspect(k); return i?.workspaceValue !== undefined || i?.workspaceFolderValue !== undefined; });
    post({ type: 'STATE', values, workspaceModified: modified });
  };
  const doctor = async () => { const s = readSettings() as any; post({ type: 'DOCTOR', checks: await runDoctor({ chromePath: s.chromePath, d2: s['tools.d2Path'], dot: s['tools.dotPath'], markitdown: s['tools.markitdownPath'] }) }); };

  w.onDidReceiveMessage(async (m: SettingsToHost) => {
    if (m.type === 'READY') { state(); void doctor(); }
    else if (m.type === 'SET') {
      if (!(m.key in SETTINGS)) return; // only registered settings can be written
      await vscode.workspace.getConfiguration(PREFIX).update(m.key, m.value, vscode.ConfigurationTarget.Global);
      post({ type: 'SAVED', key: m.key });
      state();
    } else if (m.type === 'RUN') {
      if (m.command === 'registerMcp') await vscode.commands.executeCommand('flowEditor.registerMcpServer');
      else await doctor();
    }
  });
  const sub = vscode.workspace.onDidChangeConfiguration((e) => { if (e.affectsConfiguration(PREFIX)) state(); });
  panel.onDidDispose(() => sub.dispose());
}
