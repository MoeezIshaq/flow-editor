import { ALERT_KINDS } from './extensions/alert';

export interface Diagnostic {
  code: 'unclosed-panel' | 'unknown-alert' | 'unsupported-highlight';
  message: string;
  line: number; // 0-based
  severity: 'error' | 'warning';
  source: 'flow-markdown';
}

const SOURCE = 'flow-markdown' as const;

export function lintMarkdown(markdown: string): Diagnostic[] {
  const out: Diagnostic[] = [];
  let fence: string | null = null;
  let panelOpenLine = -1;
  markdown.split(/\r?\n/).forEach((line, i) => {
    const f = /^(```|~~~)/.exec(line);
    if (f) { fence = fence === null ? f[1] : fence === f[1] ? null : fence; return; }
    if (fence !== null) return;

    if (/^:::\s*panels\s*$/.test(line)) panelOpenLine = i;
    else if (/^:::\s*$/.test(line)) panelOpenLine = -1;

    const alert = /^>\s*\[!([A-Za-z]+)\]/.exec(line);
    if (alert && !(ALERT_KINDS as readonly string[]).includes(alert[1])) {
      out.push({ code: 'unknown-alert', message: `Unknown alert type "${alert[1]}". Use ${ALERT_KINDS.join(', ')}.`, line: i, severity: 'error', source: SOURCE });
    }
    if (/(^|[^=\\])==(?!\s)[^=\n]*[^=\s]==(?!=)/.test(line)) {
      out.push({ code: 'unsupported-highlight', message: '==text== does not render in Flow. Use <mark>text</mark>.', line: i, severity: 'warning', source: SOURCE });
    }
  });
  if (panelOpenLine >= 0) {
    out.push({ code: 'unclosed-panel', message: 'Unclosed ::: panels block.', line: panelOpenLine, severity: 'error', source: SOURCE });
  }
  return out.sort((a, b) => a.line - b.line);
}
