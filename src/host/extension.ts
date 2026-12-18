import * as vscode from 'vscode';
import { FlowEditorProvider } from './editorProvider';
import { registerDiagnostics } from './diagnostics';
import { PanelEditorProvider, PdfEditorProvider, panelHtml } from './panelEditorProvider';
import { VaultService } from './vaultService';
import { XlsxEditorProvider } from './xlsxEditorProvider';
import { showSettings } from './settingsPanel';
import { HomeView } from './homeView';
import { registerCommands } from './commands';
import type { PanelToHost, PanelToWebview } from '../shared/panelMessages';
import type { PanelKind } from '../shared/panelMessages';

export function activate(context: vscode.ExtensionContext): void {
  registerDiagnostics(context);
  registerCommands(context);
  const vault = new VaultService(() => vscode.workspace.workspaceFolders?.[0]?.uri);
  context.subscriptions.push(vault);
  void vault.rebuild();
  const home = new HomeView(context, vault);
  const status = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 50);
  status.command = 'flowEditor.showStats';
  const paint = () => { const s = vault.stats(); status.text = `$(graph) ${s.notes} notes · ${s.broken} broken`; status.show(); };
  context.subscriptions.push(status, vault.onDidChange(paint));
  const open = async (rel: string) => { const u = vault.uri(rel); if (u) await vscode.commands.executeCommand('vscode.openWith', u, 'flowEditor.markdown'); };
  const provider = new FlowEditorProvider(context, () => vault.noteNames(), (rel) => vault.backlinksOf(rel));
  context.subscriptions.push(
    vscode.window.registerCustomEditorProvider(FlowEditorProvider.viewType, provider, { webviewOptions: { retainContextWhenHidden: true } }),
    ...(['sheet', 'htmlOutline', 'diagram', 'bpmn', 'excalidraw', 'vega', 'ofk'] as PanelKind[]).map((k) =>
      vscode.window.registerCustomEditorProvider(`flowEditor.${k}`, new PanelEditorProvider(context, k), { webviewOptions: { retainContextWhenHidden: true } }),
    ),
    vscode.window.registerCustomEditorProvider('flowEditor.pdf', new PdfEditorProvider(context) as any, { supportsMultipleEditorsPerDocument: true }),
    vscode.window.registerCustomEditorProvider('flowEditor.file', new PdfEditorProvider(context) as any, { supportsMultipleEditorsPerDocument: true }),
    vscode.window.registerCustomEditorProvider('flowEditor.docs', new PdfEditorProvider(context) as any, { supportsMultipleEditorsPerDocument: true }),
    vscode.window.registerCustomEditorProvider('flowEditor.xlsx', new XlsxEditorProvider(context), { supportsMultipleEditorsPerDocument: true }),
    vscode.commands.registerCommand('flowEditor.registerMcpServer', async () => {
      const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
      const store = vault.storageDir();
      if (!folder || !store) return void vscode.window.showWarningMessage('Open a folder first.');
      const file = vscode.Uri.joinPath(folder, '.vscode', 'mcp.json');
      let cfg: { servers?: Record<string, unknown> } = {};
      try { cfg = JSON.parse(new TextDecoder().decode(await vscode.workspace.fs.readFile(file))); } catch { /* new file */ }
      cfg.servers = { ...cfg.servers, 'Flow knowledge graph': { type: 'stdio', command: 'node', args: [vscode.Uri.joinPath(context.extensionUri, 'dist', 'mcp-server.js').fsPath, '--root', folder.fsPath, '--store', store] } };
      await vscode.workspace.fs.createDirectory(vscode.Uri.joinPath(folder, '.vscode'));
      await vscode.workspace.fs.writeFile(file, new TextEncoder().encode(JSON.stringify(cfg, null, 2) + '\n'));
      void vscode.window.showInformationMessage('Flow: registered the knowledge-graph MCP server in .vscode/mcp.json.');
    }),
    vscode.window.registerWebviewViewProvider(HomeView.viewType, home),
    vscode.commands.registerCommand('flowEditor.newNote', async () => {
      const folder = vscode.workspace.workspaceFolders?.[0]?.uri;
      if (!folder) return void vscode.window.showWarningMessage('Open a folder first.');
      const name = await vscode.window.showInputBox({ prompt: 'New note name', placeHolder: 'Meeting notes', validateInput: (v) => (/[\\/:*?"<>|]/.test(v) ? 'Use letters, numbers, spaces and dashes only.' : undefined) });
      if (!name?.trim()) return;
      const uri = vscode.Uri.joinPath(folder, `${name.trim()}.md`);
      try { await vscode.workspace.fs.stat(uri); } catch { await vscode.workspace.fs.writeFile(uri, new TextEncoder().encode(`---\ntitle: ${name.trim()}\n---\n\n# ${name.trim()}\n\n`)); } // never overwrite
      await vscode.commands.executeCommand('vscode.openWith', uri, 'flowEditor.markdown');
    }),
    vscode.commands.registerCommand('flowEditor.toggleTheme', async () => {
      const cfg = vscode.workspace.getConfiguration('flowEditor');
      await cfg.update('theme', cfg.get('theme') === 'dark' ? 'light' : 'dark', vscode.ConfigurationTarget.Global);
    }),
    vscode.commands.registerCommand('flowEditor.openSettings', () => showSettings(context)),
    vscode.commands.registerCommand('flowEditor.rebuildIndex', async () => { await vault.rebuild(); void vscode.window.showInformationMessage('Flow: index rebuilt.'); }),
    vscode.commands.registerCommand('flowEditor.showStats', () => { const s = vault.stats(); void vscode.window.showInformationMessage(`Flow vault: ${s.notes} notes, ${s.tags} tags, ${s.broken} broken links, ${s.orphans} orphans.`); }),
    vscode.commands.registerCommand('flowEditor.searchNotes', async () => {
      const q = await vscode.window.showInputBox({ prompt: 'Search notes (use tag:name to filter)' });
      if (!q) return;
      const hits = vault.search(q);
      const pick = await vscode.window.showQuickPick(hits.map((h) => ({ label: vault.titleOf(h.path), description: h.path, rel: h.path })), { placeHolder: `${hits.length} result(s)` });
      if (pick) await open(pick.rel);
    }),
    vscode.commands.registerCommand('flowEditor.showBrokenLinks', async () => {
      const b = vault.brokenLinks();
      const pick = await vscode.window.showQuickPick(b.map((x) => ({ label: `${x.from}:${x.line + 1}`, description: x.reason === 'missing-file' ? `"${x.target}" not found` : `heading "${x.heading}" missing in "${x.target}"`, rel: x.from })), { placeHolder: `${b.length} broken link(s)` });
      if (pick) await open(pick.rel);
    }),
    vscode.commands.registerCommand('flowEditor.openGraph', () => {
      const panel = vscode.window.createWebviewPanel('flowEditor.graph', 'Flow Graph', vscode.ViewColumn.Beside, { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist')] });
      panel.webview.html = panelHtml(panel.webview, context.extensionUri);
      const send = () => { const m: PanelToWebview = { type: 'PANEL_LOAD', kind: 'graph', fileName: 'graph', text: JSON.stringify(vault.graphData()) }; void panel.webview.postMessage(m); };
      const sub = vault.onDidChange(send);
      panel.webview.onDidReceiveMessage((m: PanelToHost) => { if (m.type === 'PANEL_READY') send(); else if (m.type === 'PANEL_OPEN') void open(m.path); });
      panel.onDidDispose(() => sub.dispose());
    }),
    vscode.commands.registerCommand('flowEditor.exportHtml', () => provider.requestExport('html')),
    vscode.commands.registerCommand('flowEditor.exportPdf', () => provider.requestExport('pdf')),
    vscode.commands.registerCommand('flowEditor.exportDocx', () => provider.requestExport('docx')),
  );
}

export function deactivate(): void {}
