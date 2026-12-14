import * as vscode from 'vscode';
import { buildGraph, Graph } from '../core/vault/graph';
import { Note, parseNote } from '../core/vault/parseNote';
import { detectHeadingRenames, expandRename, repairHeadingRename, rewriteLinksForMoves, Move } from '../core/vault/linkGuardian';
import { searchNotes } from '../core/vault/search';
import { PREFIX } from '../shared/settingsRegistry';
import { homedir } from 'os';
import { join } from 'path';
import { atomicWriteJson, buildGraphJson, buildSearchJson, flowHome, workspaceDir } from '../core/vault/store';

const cfg = () => vscode.workspace.getConfiguration(PREFIX);

/** Background index of the workspace's markdown notes: backlinks, tags, broken links, orphans, search. */
export class VaultService implements vscode.Disposable {
  private notes = new Map<string, Note>();
  private preRename: string[] = [];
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
      watcher.onDidDelete(() => this.rebuildSoon()),
      vscode.workspace.onDidSaveTextDocument((d) => void this.onSave(d)),
      vscode.workspace.onWillRenameFiles(() => { this.preRename = [...this.notes.keys()]; }),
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

  private building: Promise<void> = Promise.resolve();

  /** Rebuilds the whole index; concurrent calls are queued so the index never flashes empty or interleaves. */
  rebuild(): Promise<void> {
    this.building = this.building.then(() => this.doRebuild(), () => this.doRebuild());
    return this.building;
  }

  indexing = false;
  outgoingOf(rel: string): string[] { return this.graph.outgoing[rel] ?? []; }

  private async doRebuild(): Promise<void> {
    if (!cfg().get('indexer.enabled', true)) return;
    this.indexing = true;
    this.changed.fire();
    const files = await vscode.workspace.findFiles('**/*.{md,markdown}', '**/{node_modules,dist,build,.git}/**');
    const next = new Map<string, Note>();
    const bodies: Record<string, string> = {};
    await Promise.all(files.map(async (f) => {
      const rel = this.rel(f);
      if (this.ignored(rel)) return;
      try {
        const text = new TextDecoder().decode(await vscode.workspace.fs.readFile(f));
        next.set(rel, parseNote(rel, text));
        bodies[rel] = text;
      } catch { /* unreadable: skip */ }
    }));
    this.notes = next; // swapped in one step
    this.bodies = bodies;
    this.indexing = false;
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

  private rebuildTimer: ReturnType<typeof setTimeout> | undefined;
  /** Deleted files are dropped by a debounced rebuild, which cannot race a rename's pre-rename snapshot. */
  private rebuildSoon(): void {
    clearTimeout(this.rebuildTimer);
    this.rebuildTimer = setTimeout(() => void this.rebuild(), 300);
  }

  private schedule(): void {
    clearTimeout(this.timer);
    this.timer = setTimeout(() => this.refresh(), 250);
  }

  private refresh(): void {
    this.graph = buildGraph([...this.notes.values()]);
    this.persist();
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

  private persistTimer: ReturnType<typeof setTimeout> | undefined;
  /** Where graph.json and search.json live (readable by the MCP server and agents). */
  storageDir(): string | undefined {
    const base = this.root();
    return base && join(flowHome(process.platform, process.env, homedir()), 'storage', workspaceDir(base.fsPath));
  }

  private persist(): void {
    clearTimeout(this.persistTimer);
    this.persistTimer = setTimeout(() => {
      const dir = this.storageDir();
      if (!dir) return;
      try {
        atomicWriteJson(join(dir, 'graph.json'), buildGraphJson([...this.notes.values()], this.graph));
        atomicWriteJson(join(dir, 'search.json'), buildSearchJson(this.bodies));
      } catch (e) {
        console.warn('Flow: could not persist the index', e);
      }
    }, 500);
  }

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

  /** Link Guardian: rewrite links in every note (and moved notes themselves) after a rename or move, folders included. */
  private async onRename(e: vscode.FileRenameEvent): Promise<void> {
    if (!cfg().get('linkGuardian.autoFixOnRename', true)) return;
    const before = this.preRename.length ? this.preRename : [...this.notes.keys()];
    const moves: Move[] = e.files.flatMap(({ oldUri, newUri }) => expandRename(this.rel(oldUri), this.rel(newUri), before));
    const edit = new vscode.WorkspaceEdit();
    let touched = 0;
    for (const rel of before) {
      const newRel = moves.find((m) => m.from === rel)?.to ?? rel;
      const base = this.root();
      if (!base) continue;
      const uri = vscode.Uri.joinPath(base, newRel);
      let d: vscode.TextDocument;
      try { d = await vscode.workspace.openTextDocument(uri); } catch { continue; } // includes unsaved edits
      const text = d.getText();
      const next = rewriteLinksForMoves(text, rel, moves, before);
      if (next !== text) {
        edit.replace(uri, new vscode.Range(d.positionAt(0), d.positionAt(text.length)), next);
        touched++;
      }
    }
    if (touched) {
      if (await vscode.workspace.applyEdit(edit)) void vscode.window.setStatusBarMessage(`Flow: updated links in ${touched} file(s)`, 4000);
      else void vscode.window.showWarningMessage('Flow: could not update links after the rename.');
    }
    this.preRename = [];
    await this.rebuild();
  }

  /** When a note is saved with a renamed heading, repair links that pointed at the old anchor. */
  private async onSave(d: vscode.TextDocument): Promise<void> {
    if (!/\.(md|markdown)$/i.test(d.fileName) || !cfg().get('linkGuardian.headingRenameRepair', true)) return;
    const rel = this.rel(d.uri);
    if (this.ignored(rel)) return;
    const old = this.notes.get(rel);
    const fresh = parseNote(rel, d.getText());
    this.notes.set(rel, fresh);
    this.bodies[rel] = d.getText();
    const renames = old ? detectHeadingRenames(old.headings, fresh.headings) : [];
    if (renames.length) {
      const edit = new vscode.WorkspaceEdit();
      let touched = 0;
      for (const [other] of this.notes) {
        const base = this.root();
        if (!base) continue;
        const uri = vscode.Uri.joinPath(base, other);
        let doc: vscode.TextDocument;
        try { doc = await vscode.workspace.openTextDocument(uri); } catch { continue; }
        let text = doc.getText();
        const start = text;
        for (const r of renames) text = repairHeadingRename(text, { target: rel, doc: other, oldSlug: r.oldSlug, newText: r.newText });
        if (text !== start) { edit.replace(uri, new vscode.Range(doc.positionAt(0), doc.positionAt(start.length)), text); touched++; }
      }
      if (touched && (await vscode.workspace.applyEdit(edit))) void vscode.window.setStatusBarMessage(`Flow: repaired heading links in ${touched} file(s)`, 4000);
    }
    this.schedule();
  }

  private onWillDelete(e: vscode.FileWillDeleteEvent): void {
    if (!cfg().get('linkGuardian.warnOnDelete', true)) return;
    const hit = e.files.map((u) => ({ rel: this.rel(u), n: this.backlinksOf(this.rel(u)).length })).filter((x) => x.n > 0);
    if (hit.length) void vscode.window.showWarningMessage(`${hit.map((h) => `${h.rel} is linked from ${h.n} note(s)`).join('; ')}. Links will break.`);
  }
}
