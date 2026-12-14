import * as vscode from 'vscode';
import { execFile } from 'child_process';
import { Exec, runTool } from '../core/editors/externalTool';

const exec: Exec = (cmd, args, o) =>
  new Promise((resolve, reject) => {
    const child = execFile(cmd, args, { timeout: o.timeoutMs, maxBuffer: o.maxBuffer }, (err, stdout, stderr) => {
      if (err) return reject(Object.assign(err, { stderr }));
      resolve({ stdout });
    });
    child.stdin?.end(o.input);
  });

/** Renders D2 or Graphviz source to SVG via the installed CLI: 20 s timeout, 20 MB cap, no network. */
export function renderDiagramText(lang: 'd2' | 'dot', text: string) {
  const cfg = vscode.workspace.getConfiguration('flowEditor');
  const isD2 = lang === 'd2';
  return runTool({
    exec,
    cmd: isD2 ? cfg.get<string>('tools.d2Path') || 'd2' : cfg.get<string>('tools.dotPath') || 'dot',
    args: isD2 ? ['-', '-'] : ['-Tsvg'],
    input: text, timeoutMs: 20_000, maxBytes: 20 * 1024 * 1024,
  });
}
