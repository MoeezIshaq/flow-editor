import { execFile } from 'child_process';
import { promisify } from 'util';
import type { DoctorCheck } from '../shared/settingsPages';
import { findChrome } from './exporter';

const run = promisify(execFile);

async function version(cmd: string, args: string[] = ['--version']): Promise<string | null> {
  try { return (await run(cmd, args, { timeout: 3000 })).stdout.split('\n')[0].trim() || 'found'; } catch { return null; }
}

/** Checks the external tools Flow can use. Condensed, categorised: each check is a status, a label and a detail. */
export async function runDoctor(cfg: { chromePath: string; d2: string; dot: string; markitdown: string }): Promise<DoctorCheck[]> {
  const chrome = findChrome(cfg.chromePath);
  const [d2, dot, md, git] = await Promise.all([version(cfg.d2 || 'd2'), version(cfg.dot || 'dot', ['-V']), version(cfg.markitdown || 'markitdown'), version('git')]);
  return [
    { id: 'chrome', label: 'Chrome or Chromium (PDF export)', ok: !!chrome, detail: chrome ?? 'Not found. Set the Chrome path in Export settings.' },
    { id: 'd2', label: 'd2 (D2 diagrams)', ok: !!d2, detail: d2 ?? 'Not found on PATH.' },
    { id: 'dot', label: 'Graphviz dot', ok: !!dot, detail: dot ?? 'Not found on PATH.' },
    { id: 'markitdown', label: 'markitdown (Convert to Markdown)', ok: !!md, detail: md ?? 'Not found. Install with: pip install markitdown' },
    { id: 'git', label: 'Git (Save to Git)', ok: !!git, detail: git ?? 'Not found on PATH.' },
  ];
}
