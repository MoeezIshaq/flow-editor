import { openDocument } from '../src/core/document';

const find = (s: ReturnType<typeof openDocument>, type: string) => {
  const hits: any[] = [];
  s.editor.state.doc.descendants((n) => { if (n.type.name === type) hits.push(n); });
  return hits;
};

describe('alerts', () => {
  it('parses a GitHub alert into a callout node with its kind', () => {
    const s = openDocument('> [!WARNING]\n> Careful here.\n');
    const alerts = find(s, 'alert');
    expect(alerts).toHaveLength(1);
    expect(alerts[0].attrs.kind).toBe('WARNING');
    expect(alerts[0].textContent).toBe('Careful here.');
  });

  it('leaves a normal quote as a blockquote', () => {
    const s = openDocument('> just a quote\n');
    expect(find(s, 'alert')).toHaveLength(0);
    expect(find(s, 'blockquote')).toHaveLength(1);
  });

  it('serializes an edited alert back to GitHub syntax', () => {
    const s = openDocument('> [!NOTE]\n> Old text.\n\nafter\n');
    let from = 0;
    s.editor.state.doc.descendants((n, p) => { if (n.isText && n.text === 'Old text.') from = p; });
    s.editor.commands.insertContentAt({ from, to: from + 'Old text.'.length }, 'New text.');
    expect(s.serialize()).toBe('> [!NOTE]\n> New text.\n\nafter\n');
  });
});
