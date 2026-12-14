import * as vscode from 'vscode';
import { buildGraph, Graph } from '../core/vault/graph';
import { Note, parseNote } from '../core/vault/parseNote';
import { rewriteLinksForRename } from '../core/vault/linkGuardian';
import { searchNotes } from '../core/vault/search';
import { PREFIX } from '../shared/settingsRegistry';

const cfg = () => vscode.workspace.getConfiguration(PREFIX);

/** Background index of the workspace's markdown notes: backlinks, tags, broken links, orphans, search. */
export class VaultService implements vscode.Disposable {
  private notes = new Map<string, Note>();
  private bodies: Record<string, string> = {};
  private graph: Graph = buildGraph([]);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private readonly diagnostics = vscode.languages.createDiagnosticCollection('flow-links');
  private readonly changed = new vscode.EventEmitter<void>();
  readonly onDidChange = this.changed.event;
  private readonly subs: vscode.Disposable[] = [this.diagnostics, this.changed];

  constructor(private readonly root: () => vscode.Uri | undefined) {
    const watcher = vscode.workspace.createFileSystemWatcher('**/*.{md,markdown}');
    this.subs.push(
      watcher,
      watcher.onDidCreate((u) => void this.reindexFile(u)),
      watcher.onDidChange((u) => void this.reindexFile(u)),
      watcher.onDidDelete((u) => { this.notes.delete(this.rel(u)); this.schedule(); }),
      vscode.workspace.onDidRenameFiles((e) => void this.onRename(e)),
      vscode.workspace.onWillDeleteFiles((e) => this.onWillDelete(e)),
    );
  }

  dispose(): void { this.subs.forEach((s) => s.dispose()); }

  private rel(u: vscode.Uri): string { return vscode.workspace.asRelativePath(u, false).replace(/\\/g, '/'); }
  private ignored(rel: string): boolean {
    const skip = String(cfg().get('linkGuardian.ignore', '')).split('\n').map((s) => s.trim()).filter(Boolean);
    return rel.split('/').some((seg) => seg.startsWith('.') || skip.includes(seg));
  }

  async rebuild(): Promise<void> {
    if (!cfg().get('indexer.enabled', true)) return;
    this.notes.clear();
    const files = await vscode.workspace.findFiles('**/*.{md,markdown}', '**/{node_modules,dist,build,.git}/**');
    await Promise.all(files.map((f) => this.reindexFile(f, false)));
    this.refresh();
  }

  private async reindexFile(u: vscode.Uri, refresh = true): Promise<void> {
    const rel = this.rel(u);
    if (this.ignored(rel)) return;
    try {
      const text = new TextDecoder().decode(await vscode.workspace.fs.readFile(u));
      this.notes.set(rel, parseNote(rel, text));
      this.bodies[rel] = text;
    } catch { this.notes.delete(rel); }
    if (refresh) this.schedule();
  }

  private schedule(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.refresh(), 250);
  }

  private refresh(): void {
    this.graph = buildGraph([...this.notes.values()]);
    this.diagnostics.clear();
    const base = this.root();
    if (base) {
      const byFile = new Map<string, vscode.Diagnostic[]>();
      for (const b of this.graph.broken) {
        const range = new vscode.Range(b.line, 0, b.line, 1000);
        const d = new vscode.Diagnostic(range, b.reason === 'missing-file' ? `Broken link: "${b.target}" not found.` : `Broken link: heading "${b.heading}" not found in "${b.target}".`, vscode.DiagnosticSeverity.Warning);
        d.source = 'flow-links';
        d.code = b.reason;
        (byFile.get(b.from) ?? byFile.set(b.from, []).get(b.from)!).push(d);
      }
      byFile.forEach((ds, rel) => this.diagnostics.set(vscode.Uri.joinPath(base, rel), ds));
    }
    this.changed.fire();
  }

  noteNames(): string[] { return [...this.notes.keys()].map((p) => p.replace(/\.(md|markdown)$/i, '')); }

  stats() {
    return { notes: this.notes.size, broken: this.graph.broken.length, orphans: this.graph.orphans.length, tags: Object.keys(this.graph.tagIndex).length };
  }
  brokenLinks() { return this.graph.broken; }
  search(q: string) { return searchNotes([...this.notes.values()], this.bodies, q); }
  titleOf(rel: string) { return this.notes.get(rel)?.title ?? rel; }
  backlinksOf(rel: string) { return this.graph.backlinks[rel] ?? []; }
  graphData() {
    const ids = [...this.notes.keys()];
    return {
      nodes: ids.map((id) => ({ id, name: this.notes.get(id)!.title })),
      links: Object.entries(this.graph.outgoing).flatMap(([s, ts]) => ts.map((t) => ({ source: s, target: t }))),
    };
  }
  uri(rel: string): vscode.Uri | undefined { const b = this.root(); return b && vscode.Uri.joinPath(b, rel); }

  /** Link Guardian: rewrite links in every note (and the moved note itself) after a rename or move. */
  private async onRename(e: vscode.FileRenameEvent): Promise<void> {
    if (!cfg().get('linkGuardian.autoFixOnRename', true)) return;
    const edit = new vscode.WorkspaceEdit();
    const seen = new Set<string>();
    let touched = 0;
    for (const { oldUri, newUri } of e.files) {
      const from = this.rel(oldUri), to = this.rel(newUri);
      if (!/\.(md|markdown)$/i.test(from)) continue;
      for (const [rel] of this.notes) {
        const docMoved = rel === from;
        const docPath = docMoved ? to : rel;
        const uri = docMoved ? newUri : this.uri(rel);
        if (!uri) continue;
        let d: vscode.TextDocument;
        try { d = await vscode.workspace.openTextDocument(uri); } catch { continue; } // includes unsaved edits
        const text = d.getText();
        const next = rewriteLinksForRename(text, { doc: docPath, from, to, docMoved });
        if (next !== text && !seen.has(uri.toString())) {
          seen.add(uri.toString());
          edit.replace(uri, new vscode.Range(d.positionAt(0), d.positionAt(text.length)), next);
          touched++;
        }
      }
    }
    if (touched) {
      await vscode.workspace.applyEdit(edit);
      void vscode.window.setStatusBarMessage(`Flow: updated links in ${touched} file(s)`, 4000);
    }
    await this.rebuild();
  }

  private onWillDelete(e: vscode.FileWillDeleteEvent): void {
    if (!cfg().get('linkGuardian.warnOnDelete', true)) return;
    const hit = e.files.map((u) => ({ rel: this.rel(u), n: this.backlinksOf(this.rel(u)).length })).filter((x) => x.n > 0);
    if (hit.length) void vscode.window.showWarningMessage(`${hit.map((h) => `${h.rel} is linked from ${h.n} note(s)`).join('; ')}. Links will break.`);
  }
}
