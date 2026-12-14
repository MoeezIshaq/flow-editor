import { openDocument } from '../src/core/document';

/** Edit the word "END" so the block is re-serialized, proving the syntax survives a real round trip. */
function viaEdit(md: string): string {
  const s = openDocument(md);
  let pos = -1;
  s.editor.state.doc.descendants((n, p) => {
    if (n.isText && pos < 0 && n.text!.includes('END')) pos = p + n.text!.indexOf('END');
  });
  s.editor.commands.insertContentAt({ from: pos, to: pos + 3 }, 'end');
  return s.serialize();
}

const cases: Record<string, string> = {
  highlight: 'A <mark>hot</mark> take END.\n',
  underline: 'An ++underlined++ word END.\n',
  color: 'A <span style="color: #E53935">blocked</span> item END.\n',
  wikilink: 'See [[note]] and [[doc|label]] END.\n',
  hashtag: 'Tagged #tag and #team/platform END.\n',
  reviewInline: 'Fix this %%reword please%% END.\n',
  embedInline: 'Inline ![[doc|label]] chip END.\n',
};

describe('extended syntax round trip', () => {
  for (const [name, md] of Object.entries(cases)) {
    it(`${name} survives an edit in its block`, () => {
      expect(viaEdit(md)).toBe(md.replace('END', 'end'));
    });
  }
  it('escaped review marker stays literal', () => {
    expect(viaEdit('Literal \\%% not a comment END.\n')).toBe('Literal \\%% not a comment end.\n');
  });
  it('hashtags must start with a letter', () => {
    const s = openDocument('Cost is #5 and #tag.\n');
    const names: string[] = [];
    s.editor.state.doc.descendants((n) => { if (n.type.name === 'hashtag') names.push(n.attrs.tag); });
    expect(names).toEqual(['tag']);
  });
});

describe('node structure', () => {
  const find = (md: string, type: string) => {
    const hits: any[] = [];
    openDocument(md).editor.state.doc.descendants((n) => { if (n.type.name === type) hits.push(n); });
    return hits;
  };
  it('wikilink exposes target and label', () => {
    expect(find('[[doc|label]]\n', 'wikilink')[0].attrs).toMatchObject({ target: 'doc', label: 'label' });
  });
  it('embed alone on a line is a card, inline is a chip', () => {
    expect(find('![[doc]]\n', 'embedCard')).toHaveLength(1);
    expect(find('text ![[doc]] text\n', 'embedChip')).toHaveLength(1);
  });
  it('review comment exposes its text', () => {
    expect(find('x %%todo%% y\n', 'reviewComment')[0].attrs.text).toBe('todo');
  });
});
