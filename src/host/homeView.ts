import * as vscode from 'vscode';
import { randomBytes } from 'crypto';
import { HomeState, HomeToHost, HomeToWebview, stripFor } from '../shared/homeTypes';
import type { VaultService } from './vaultService';

/** Flow Home sidebar (activity bar container "Flow"): Note, Workspace, Activity. */
export class HomeView implements vscode.WebviewViewProvider {
  static readonly viewType = 'flowEditor.home';
  private view?: vscode.WebviewView;
  private recent: string[] = [];

  constructor(private readonly context: vscode.ExtensionContext, private readonly vault: VaultService) {
    this.recent = context.globalState.get<string[]>('flow.recent', []);
    context.subscriptions.push(
      vault.onDidChange(() => this.push()),
      vscode.window.tabGroups.onDidChangeTabs(() => { this.trackRecent(); this.push(); }),
    );
  }

  private activeRel(): { rel?: string; outside: boolean } {
    const input = vscode.window.tabGroups.activeTabGroup.activeTab?.input as { uri?: vscode.Uri; viewType?: string } | undefined;
    if (!input?.uri || !/\.(md|markdown)$/i.test(input.uri.fsPath)) return { outside: false };
    const folder = vscode.workspace.getWorkspaceFolder(input.uri);
    return folder ? { rel: vscode.workspace.asRelativePath(input.uri, false).replace(/\\/g, '/'), outside: false } : { outside: true };
  }

  private trackRecent(): void {
    const { rel } = this.activeRel();
    if (!rel) return;
    this.recent = [rel, ...this.recent.filter((r) => r !== rel)].slice(0, 8);
    void this.context.globalState.update('flow.recent', this.recent);
  }

  private state(): HomeState {
    const hasFolder = !!vscode.workspace.workspaceFolders?.length;
    const s = this.vault.stats();
    const broken = this.vault.brokenLinks();
    const { rel, outside } = this.activeRel();
    const mine = rel ? broken.filter((b) => b.from === rel) : [];
    const indexing = this.vault.indexing;
    return {
      hasFolder, noteOutside: outside,
      note: rel ? { title: this.vault.titleOf(rel), path: rel, outgoing: this.vault.outgoingOf(rel).length, incoming: this.vault.backlinksOf(rel).length, problems: mine.map((b) => ({ target: b.target, reason: b.reason })) } : null,
      workspace: { ...s, attention: broken.slice(0, 20).map((b) => ({ from: b.from, target: b.target, reason: b.reason })), recent: this.recent },
      activity: {
        running: indexing ? [{ label: 'Index', phase: 'Reading notes' }] : [],
        problems: broken.slice(0, 20).map((b) => ({ text: `${b.target}: ${b.reason === 'missing-file' ? 'file not found' : 'heading not found'}`, path: b.from })),
        index: [{ label: 'Notes', value: String(s.notes) }, { label: 'Tags', value: String(s.tags) }, { label: 'Orphans', value: String(s.orphans) }, { label: 'Storage', value: this.vault.storageDir() ?? 'none' }],
      },
      strip: stripFor({ indexing, broken: s.broken, hasFolder }),
    };
  }

  push(): void {
    if (!this.view) return;
    try { void this.view.webview.postMessage({ type: 'STATE', state: this.state() } satisfies HomeToWebview); }
    catch (e) { void this.view.webview.postMessage({ type: 'ERROR', message: e instanceof Error ? e.message : String(e) } satisfies HomeToWebview); }
  }

  resolveWebviewView(view: vscode.WebviewView): void {
    this.view = view;
    const w = view.webview;
    w.options = { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'dist')] };
    const nonce = randomBytes(16).toString('base64');
    const u = (f: string) => w.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'dist', f));
    w.html = `<!DOCTYPE html><html><head><meta charset="UTF-8"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${w.cspSource} 'unsafe-inline'; font-src ${w.cspSource}; script-src 'nonce-${nonce}';"><link rel="stylesheet" href="${u('webview.css')}"><link rel="stylesheet" href="${u('home.css')}"></head><body><div id="root"></div><script nonce="${nonce}" src="${u('home.js')}"></script></body></html>`;
    w.onDidReceiveMessage(async (m: HomeToHost) => {
      if (m.type === 'READY') { this.trackRecent(); this.push(); }
      else if (m.type === 'OPEN') { const u2 = this.vault.uri(m.path); if (u2) await vscode.commands.executeCommand('vscode.openWith', u2, 'flowEditor.markdown'); }
      else if (m.type === 'REBUILD' || m.type === 'RESCAN') { await this.vault.rebuild(); this.push(); }
      else if (m.type === 'OPEN_GRAPH') await vscode.commands.executeCommand('flowEditor.openGraph');
      else if (m.type === 'NEW_NOTE') await vscode.commands.executeCommand('flowEditor.newNote');
      else if (m.type === 'OPEN_FOLDER') await vscode.commands.executeCommand('workbench.action.files.openFolder');
    });
  }
}
