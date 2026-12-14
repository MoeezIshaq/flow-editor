export type PreviewKind = 'markdown' | 'code' | 'other';

const CODE = /\.(ts|tsx|js|jsx|mjs|cjs|json|jsonc|css|scss|html?|ya?ml|toml|py|rb|go|rs|java|kt|c|h|cpp|hpp|cs|sh|zsh|sql|xml|txt|ini|env|d2|dot|gv|vl|bpmn|csv|tsv)$/i;

export function previewKind(path: string): PreviewKind {
  return /\.(md|markdown)$/i.test(path) ? 'markdown' : CODE.test(path) ? 'code' : 'other';
}

/** First `maxLines` lines / `maxChars` characters of a file, for the hover card. */
export function previewSnippet(text: string, maxLines = 24, maxChars = 2000): { text: string; truncated: boolean } {
  const lines = text.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n');
  let out = lines.slice(0, maxLines).join('\n');
  let truncated = lines.length > maxLines;
  if (out.length > maxChars) { out = out.slice(0, maxChars); truncated = true; }
  return { text: out, truncated };
}
