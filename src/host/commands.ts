import * as vscode from 'vscode';
import { execFile } from 'child_process';
import { existsSync } from 'fs';
import { writeFile } from 'fs/promises';
import { basename, dirname, extname, join } from 'path';
import { promisify } from 'util';
import { splitSlides, DividerType } from '../core/presentation';
import { runTool } from '../core/editors/externalTool';
import { panelHtml } from './panelEditorProvider';
import { readSettings } from './extensionConfig';
import type { PanelToHost, PanelToWebview } from '../shared/panelMessages';

const run = promisify(execFile);

function activeMarkdownDocument(): vscode.TextDocument | undefined {
  const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
  const input = tab?.input as { uri?: vscode.Uri } | undefined;
  return input?.uri && vscode.workspace.textDocuments.find((d) => d.uri.toString() === input.uri!.toString());
}

export function registerCommands(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('flowEditor.startPresentation', () => {
      const doc = activeMarkdownDocument();
      if (!doc) return void vscode.window.showWarningMessage('Open a Markdown file in Flow Editor first.');
      const s = readSettings();
      const slides = splitSlides(doc.getText(), s.presentationDividerType as DividerType);
      const panel = vscode.window.createWebviewPanel('flowEditor.presentation', `Present: ${basename(doc.fileName)}`, vscode.ViewColumn.Active, { enableScripts: true, localResourceRoots: [vscode.Uri.joinPath(context.extensionUri, 'dist')] });
      panel.webview.html = panelHtml(panel.webview, context.extensionUri);
      panel.webview.onDidReceiveMessage((m: PanelToHost) => {
        if (m.type !== 'PANEL_READY') return;
        const msg: PanelToWebview = { type: 'PANEL_LOAD', kind: 'presentation', fileName: doc.fileName, text: '', slides, present: { fontSize: s.presentationFontSize, widthPct: s.presentationPageWidthPct } };
        void panel.webview.postMessage(msg);
      });
    }),

    vscode.commands.registerCommand('flowEditor.saveToGit', async () => {
      const doc = activeMarkdownDocument();
      if (!doc) return void vscode.window.showWarningMessage('Open a file in Flow Editor first.');
      await doc.save();
      const cwd = dirname(doc.fileName);
      try {
        await run('git', ['add', '--', doc.fileName], { cwd });
        const { stdout } = await run('git', ['commit', '-m', `Update ${basename(doc.fileName)}`, '--', doc.fileName], { cwd });
        void vscode.window.showInformationMessage(`Flow: committed ${basename(doc.fileName)}. ${stdout.split('\n')[0]}`);
      } catch (e: any) {
        const msg = String(e?.stdout || e?.stderr || e?.message || e);
        void vscode.window.showWarningMessage(/nothing (added )?to commit|no changes added/i.test(msg) ? 'Flow: nothing to commit.' : `Flow: git failed: ${msg.split('\n')[0]}`);
      }
    }),

    vscode.commands.registerCommand('flowEditor.convertToMarkdown', async () => {
      const [src] = (await vscode.window.showOpenDialog({ canSelectMany: false, filters: { Documents: ['docx', 'pptx', 'pdf', 'xlsx', 'html'] } })) ?? [];
      if (!src) return;
      const cmd = vscode.workspace.getConfiguration('flowEditor').get<string>('tools.markitdownPath') || 'markitdown';
      const r = await runTool({
        exec: async (c, a, o) => run(c, a, { timeout: o.timeoutMs, maxBuffer: o.maxBuffer }),
        cmd, args: [src.fsPath], input: '', timeoutMs: 120_000, maxBytes: 50 * 1024 * 1024,
      });
      if (!r.ok) return void vscode.window.showErrorMessage(`Flow: convert failed. ${r.error} (install with: pip install markitdown)`);
      const stem = join(dirname(src.fsPath), basename(src.fsPath, extname(src.fsPath)));
      let out = `${stem}.md`;
      for (let i = 1; existsSync(out); i++) out = `${stem} (${i}).md`; // never overwrite an existing note
      await writeFile(out, r.output);
      await vscode.commands.executeCommand('vscode.openWith', vscode.Uri.file(out), 'flowEditor.markdown');
    }),
  );
}
