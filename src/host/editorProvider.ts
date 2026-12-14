import * as vscode from 'vscode';
import { randomBytes } from 'crypto';
import { HostToWebview, ToHost, ToWebview } from '../shared/messages';
import { route } from './messageRouter';
import { applyEdit, minimalEdit } from './minimalEdit';
import { EchoTracker } from './echoTracker';
import { readSettings } from './extensionConfig';
import { PREFIX } from '../shared/settingsRegistry';
import { exportDocument } from './exporter';
import { renderDiagramText } from './diagramTools';
import { newFile } from '../core/editors/templates';
import { readWorkbook, writeWorkbook } from '../core/editors/xlsx';
import { parseTable, serializeTable } from '../core/editors/sheet';
import { SHELL_HTML } from '../shared/shell';
import { resolveLinkTarget } from '../core/links';
import { previewKind, previewSnippet } from '../core/preview';
import { isOversize, relativeMediaPath, resolveMediaDir, safeFileName, uniqueName } from '../core/media';
import { HOST_COMMANDS, ExportFormat, LinkPreview, SheetData } from '../shared/messages';

export class FlowEditorProvider implements vscode.CustomTextEditorProvider {
  static readonly viewType = 'flowEditor.markdown';
  private readonly writing = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 49);
  private active?: { post(m: ToWebview): void };

  /** Asks the focused Flow editor to send its rendered document for export. */
  requestExport(format: ExportFormat): void {
    if (!this.active) void vscode.window.showWarningMessage('Open a Markdown file in Flow Editor first.');
    else this.active.post({ type: HostToWebview.EXPORT_REQUEST, format });
  }

  constructor(private readonly context: vscode.ExtensionContext, private readonly noteNames: () => string[] = () => [], private readonly backlinksOf: (rel: string) => string[] = () => []) {}

  private async resolve(document: vscode.TextDocument, raw: string) {
    const folder = vscode.workspace.getWorkspaceFolder(document.uri)?.uri ?? vscode.Uri.joinPath(document.uri, '..');
    const rel = vscode.workspace.asRelativePath(document.uri, false).replace(/\\/g, '/');
    const all = this.noteNames().map((n) => `${n}.md`);
    const t = resolveLinkTarget(raw, rel, all);
    if (t.kind !== 'file') return { t, uri: undefined as vscode.Uri | undefined };
    const uri = vscode.Uri.joinPath(folder, t.path);
    try { await vscode.workspace.fs.stat(uri); } catch { return { t: { kind: 'missing' as const, target: raw }, uri: undefined }; }
    return { t, uri };
  }

  private async openLink(document: vscode.TextDocument, raw: string): Promise<void> {
    const { t, uri } = await this.resolve(document, raw);
    if (t.kind === 'url') void vscode.env.openExternal(vscode.Uri.parse(t.url));
    else if (t.kind === 'file' && uri) void vscode.commands.executeCommand('vscode.open', uri);
    else if (t.kind === 'missing') void vscode.window.showWarningMessage(`Flow: link target not found: ${t.target}`);
    else if (t.kind === 'blocked') void vscode.window.showWarningMessage('Flow: this link type is blocked.');
  }

  /** Reads a bounded preview of a link target for the hover card. Never reads binary or huge files. */
  private async previewLink(document: vscode.TextDocument, raw: string): Promise<LinkPreview> {
    const { t, uri } = await this.resolve(document, raw);
    if (t.kind === 'url') return { kind: 'url', url: t.url };
    if (t.kind === 'missing') return { kind: 'missing', target: t.target };
    if (t.kind !== 'file' || !uri) return { kind: 'blocked' };
    const kind = previewKind(t.path);
    if (kind === 'other') return { kind: 'other', path: t.path };
    const bytes = await vscode.workspace.fs.readFile(uri);
    if (bytes.length > 1_000_000 || bytes.subarray(0, 4096).includes(0)) return { kind: 'other', path: t.path };
    const snip = previewSnippet(new TextDecoder().decode(bytes));
    return { kind, path: t.path, text: snip.text, truncated: snip.truncated, language: t.path.split('.').pop()!.toLowerCase() };
  }

  private async openAsText(document: vscode.TextDocument, raw: string): Promise<void> {
    const uri = raw === '.' ? document.uri : (await this.resolve(document, raw)).uri;
    if (uri) await vscode.commands.executeCommand('vscode.openWith', uri, 'default');
  }

  async resolveCustomTextEditor(document: vscode.TextDocument, panel: vscode.WebviewPanel): Promise<void> {
    const webview = panel.webview;
    const docDir = vscode.Uri.joinPath(document.uri, '..');
    webview.options = {
      enableScripts: true,
      localResourceRoots: [vscode.Uri.joinPath(this.context.extensionUri, 'dist'), docDir, ...(vscode.workspace.workspaceFolders ?? []).map((f) => f.uri)],
    };
    webview.html = this.html(webview);

    const echoes = new EchoTracker();
    const writing = this.writing;
    const sendDirty = () => post({ type: HostToWebview.DIRTY, dirty: document.isDirty });
    const post = (m: ToWebview) => void webview.postMessage(m);
    const me = { post };
    this.active = me;
    panel.onDidChangeViewState((e) => { if (e.webviewPanel.active) this.active = me; });

    const ctx: any = {
      getText: () => document.getText(),
      postUpdate: (markdown: string) => {
        sendDirty();
        post({ type: HostToWebview.SETTINGS_UPDATE, settings: readSettings() });
        post({ type: HostToWebview.NOTES, names: this.noteNames() });
        const rel = vscode.workspace.asRelativePath(document.uri, false).replace(/\\/g, '/');
        void Promise.resolve(vscode.workspace.fs.stat(document.uri)).then((st) => st.mtime, () => Date.now()).then((updatedAt) =>
          post({ type: HostToWebview.UPDATE, markdown, baseUri: webview.asWebviewUri(docDir).toString(), updatedAt, backlinks: this.backlinksOf(rel) }));
      },
      runCommand: async (command: string) => {
        const id = (HOST_COMMANDS as Record<string, string>)[command];
        if (id) await vscode.commands.executeCommand(id); // allow-listed commands only
      },
      replaceText: async (next: string) => {
        const old = document.getText();
        const toDocEol = document.eol === vscode.EndOfLine.CRLF ? (t: string) => t.replace(/\r?\n/g, '\r\n') : (t: string) => t.replace(/\r\n/g, '\n');
        const edit = minimalEdit(old, toDocEol(next));
        if (!edit) return;
        const expected = applyEdit(old, edit);
        echoes.expect(expected);
        const we = new vscode.WorkspaceEdit();
        we.replace(document.uri, new vscode.Range(document.positionAt(edit.start), document.positionAt(edit.end)), edit.text);
        if (!(await vscode.workspace.applyEdit(we))) {
          echoes.cancel(expected);
          void vscode.window.showWarningMessage('Flow Editor: this document could not be edited (read-only or changed).');
        }
      },
    };

    ctx.stats = (words: number, readingMinutes: number) => { writing.text = `$(pencil) ${words} words \u00b7 ${readingMinutes} min`; writing.tooltip = 'Writing: word count and reading time'; writing.show(); };
    ctx.createFile = async (kind: import('../core/editors/templates').NewFileKind, name?: string) => {
      try {
        const settings = readSettings();
        const ws = vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath ?? vscode.Uri.joinPath(document.uri, '..').fsPath;
        const dir = vscode.Uri.file(resolveMediaDir({ mode: settings.mediaPathBase as any, docPath: document.uri.fsPath, workspace: ws, mediaPath: settings.mediaPath }));
        await vscode.workspace.fs.createDirectory(dir);
        const taken = new Set((await vscode.workspace.fs.readDirectory(dir)).map(([n]) => n));
        const f = await newFile(kind, taken, name);
        const uri = vscode.Uri.joinPath(dir, f.fileName);
        await vscode.workspace.fs.writeFile(uri, f.bytes);
        const rel = relativeMediaPath(document.uri.fsPath, uri.fsPath).replace(/\\/g, '/');
        post({ type: HostToWebview.FILE_CREATED, kind, path: rel, name: f.fileName.replace(/\.[^.]+(\.svg)?$/, '') });
      } catch (e) {
        void vscode.window.showErrorMessage(`Flow Editor: could not create the file. ${e instanceof Error ? e.message : String(e)}`);
      }
    };
    ctx.writeSheet = async (path: string, sheets: import('../core/editors/xlsx').Sheets) => {
      try {
        const { t, uri } = await this.resolve(document, path);
        const ext = uri?.fsPath.split('.').pop()?.toLowerCase();
        if (t.kind !== 'file' || !uri || !['xlsx', 'csv', 'tsv'].includes(ext!)) return void vscode.window.showWarningMessage('Flow Editor: that spreadsheet could not be found, so the change was not saved.');
        const bytes = ext === 'xlsx' ? await writeWorkbook(sheets) : new TextEncoder().encode(serializeTable(sheets[0]?.rows ?? [], ext === 'tsv' ? '\t' : ','));
        await vscode.workspace.fs.writeFile(uri, bytes);
      } catch (e) {
        void vscode.window.showErrorMessage(`Flow Editor: could not save the spreadsheet. ${e instanceof Error ? e.message : String(e)}`);
      }
    };
    ctx.renderDiagram = async (id: number, lang: string, source: string) => {
      const kind = lang === 'd2' ? 'd2' : 'dot';
      const r = await renderDiagramText(kind, source);
      post(r.ok ? { type: HostToWebview.DIAGRAM_RESULT, id, ok: true, svg: r.output } : { type: HostToWebview.DIAGRAM_RESULT, id, ok: false, error: r.error });
    };
    ctx.sheetData = async (path: string) => {
      let data: SheetData;
      try {
        const { t, uri } = await this.resolve(document, path);
        if (t.kind === 'missing' || !uri) data = { ok: false, error: 'Linked file not found.', missing: true };
        else {
          const bytes = await vscode.workspace.fs.readFile(uri);
          const ext = uri.fsPath.split('.').pop()!.toLowerCase();
          const sheets = ext === 'xlsx' ? await readWorkbook(bytes) : [{ name: uri.fsPath.split('/').pop()!, rows: parseTable(new TextDecoder().decode(bytes), ext === 'tsv' ? '\t' : ',') }];
          const first = sheets[0];
          data = { ok: true, sheet: first.name, rows: first.rows, sheets: sheets as import('../core/editors/xlsx').Sheets, totalRows: first.rows.length, truncated: false };
        }
      } catch (e) {
        data = { ok: false, error: e instanceof Error ? e.message : String(e) };
      }
      post({ type: HostToWebview.SHEET_DATA, path, data });
    };
    ctx.openLink = (target: string) => this.openLink(document, target);
    ctx.openAsText = (target: string) => this.openAsText(document, target);
    ctx.previewLink = async (target: string) => {
      let preview: LinkPreview;
      try { preview = await this.previewLink(document, target); } catch { preview = { kind: 'missing', target }; }
      post({ type: HostToWebview.PREVIEW, target, preview });
    };
    ctx.saveImage = async (name: string, base64: string) => {
      const settings = readSettings();
      const ws = vscode.workspace.getWorkspaceFolder(document.uri)?.uri.fsPath ?? vscode.Uri.joinPath(document.uri, '..').fsPath;
      const dir = resolveMediaDir({ mode: settings.mediaPathBase as any, docPath: document.uri.fsPath, workspace: ws, mediaPath: settings.mediaPath });
      const dirUri = vscode.Uri.file(dir);
      await vscode.workspace.fs.createDirectory(dirUri);
      const taken = new Set((await vscode.workspace.fs.readDirectory(dirUri)).map(([n]) => n));
      const file = uniqueName(safeFileName(name || 'image.png') || 'image.png', taken);
      const bytes = Buffer.from(base64, 'base64');
      await vscode.workspace.fs.writeFile(vscode.Uri.joinPath(dirUri, file), bytes);
      const src = relativeMediaPath(document.uri.fsPath, vscode.Uri.joinPath(dirUri, file).fsPath).replace(/\\/g, '/');
      const warning = !settings['imageResize.skipWarning'] && isOversize(bytes.length) ? `Image is ${(bytes.length / 1048576).toFixed(1)} MB. Consider resizing it.` : undefined;
      post({ type: HostToWebview.IMAGE_SAVED, src, alt: file.replace(/\.[^.]+$/, ''), warning });
    };
    (ctx as any).exportDocument = async (format: ExportFormat, doc: unknown, diagrams: Record<string, string>) => {
      try {
        await exportDocument(document.uri, format, doc, diagrams, readSettings().chromePath);
      } catch (e) {
        void vscode.window.showErrorMessage(`Flow Editor export failed: ${e instanceof Error ? e.message : String(e)}`);
      }
    };

    const subs = [
      webview.onDidReceiveMessage((m: ToHost) => {
        Promise.resolve(route(m, ctx)).catch((e) => vscode.window.showErrorMessage(`Flow Editor: ${e instanceof Error ? e.message : String(e)}`));
      }),
      vscode.workspace.onDidChangeTextDocument((e) => {
        if (e.document.uri.toString() !== document.uri.toString()) return;
        sendDirty();
        if (e.contentChanges.length === 0 || echoes.consume(document.getText())) return;
        ctx.postUpdate(document.getText());
      }),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (e.affectsConfiguration(PREFIX)) post({ type: HostToWebview.SETTINGS_UPDATE, settings: readSettings() });
      }),
      vscode.workspace.onDidSaveTextDocument((d) => {
        if (d.uri.toString() === document.uri.toString()) { post({ type: HostToWebview.SAVED }); sendDirty(); }
      }),
    ];
    panel.onDidDispose(() => {
      subs.forEach((s) => s.dispose());
      if (this.active === me) this.active = undefined;
    });
  }

  private html(webview: vscode.Webview): string {
    const nonce = randomBytes(16).toString('base64');
    const script = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview.js'));
    const css = webview.asWebviewUri(vscode.Uri.joinPath(this.context.extensionUri, 'dist', 'webview.css'));
    return `<!DOCTYPE html><html><head><meta charset="UTF-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${webview.cspSource} 'unsafe-inline'; img-src ${webview.cspSource} https: data:; font-src ${webview.cspSource}; script-src 'nonce-${nonce}';">
<link rel="stylesheet" href="${css}"></head>
<body>${SHELL_HTML}<script nonce="${nonce}" src="${script}"></script></body></html>`;
  }
}
