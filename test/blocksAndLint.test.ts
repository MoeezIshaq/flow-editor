import { openDocument } from '../src/core/document';
import { lintMarkdown } from '../src/core/lint';
import { computeToc } from '../src/core/outline';
import { SYNTAX, syntaxDocs } from '../src/core/syntaxRegistry';

const find = (md: string, type: string) => {
  const hits: any[] = [];
  openDocument(md).editor.state.doc.descendants((n) => { if (n.type.name === type) hits.push(n); });
  return hits;
};
const edited = (md: string) => {
  const s = openDocument(md);
  s.editor.commands.insertContentAt(s.editor.state.doc.content.size, { type: 'paragraph', content: [{ type: 'text', text: 'END' }] });
  return s.serialize();
};

describe('panels', () => {
  const md = '::: panels\n| :check:<br>Fast<br>Quick builds | :icon[ph:rocket-bold]:<br>Launch<br>Ship it |\n| --- | --- |\n:::\n';
  it('parses cells into icon, title and body', () => {
    const p = find(md, 'panels')[0];
    expect(p.attrs.panels).toEqual([
      { icon: ':check:', title: 'Fast', body: 'Quick builds' },
      { icon: ':icon[ph:rocket-bold]:', title: 'Launch', body: 'Ship it' },
    ]);
  });
  it('writes the same syntax back and keeps the block intact when other blocks change', () => {
    expect(edited(md)).toBe(md + '\nEND\n');
  });
  it('serializes an edited panel back to the panel syntax', () => {
    const s = openDocument(md);
    s.editor.state.doc.descendants((n, pos) => {
      if (n.type.name === 'panels') s.editor.view.dispatch(s.editor.state.tr.setNodeMarkup(pos, undefined, { panels: [{ icon: ':check:', title: 'New', body: 'Body' }] }));
    });
    expect(s.serialize()).toBe('::: panels\n| :check:<br>New<br>Body |\n| --- |\n:::\n');
  });
});

describe('toc fence', () => {
  it('parses level and round-trips', () => {
    const md = '```toc\nlevel: 2\n```\n\n# A\n\n## B\n';
    expect(find(md, 'toc')[0].attrs.level).toBe(2);
    expect(edited(md)).toBe(md + '\nEND\n');
  });
  it('computes the list from headings up to the level', () => {
    expect(computeToc('# A\n## B\n### C\n', 2)).toEqual([{ level: 1, text: 'A', line: 0 }, { level: 2, text: 'B', line: 1 }]);
  });
});

describe('file cards', () => {
  it('shows a diagram or document link alone in its paragraph as a card', () => {
    const cards = find('![Flow](flow.bpmn)\n\n![sheet](data.xlsx)\n', 'fileCard');
    expect(cards.map((c) => c.attrs.path)).toEqual(['flow.bpmn', 'data.xlsx']);
  });
  it('keeps normal images and plain links as they are', () => {
    expect(find('![pic](pic.png)\n', 'fileCard')).toHaveLength(0);
    expect(find('[Flow](flow.bpmn)\n', 'fileCard')).toHaveLength(0);
  });
  it('round-trips', () => {
    expect(edited('![Flow](flow.bpmn)\n')).toBe('![Flow](flow.bpmn)\n\nEND\n');
  });
});

describe('linter (source flow-markdown)', () => {
  const codes = (md: string) => lintMarkdown(md).map((d) => `${d.code}@${d.line}`);
  it('flags an unclosed panel', () => {
    expect(codes('text\n\n::: panels\n| a |\n')).toEqual(['unclosed-panel@2']);
  });
  it('flags unknown alert types', () => {
    expect(codes('> [!NOTES]\n> hi\n')).toEqual(['unknown-alert@0']);
    expect(codes('> [!NOTE]\n> hi\n')).toEqual([]);
  });
  it('flags ==highlight== because only <mark> renders', () => {
    expect(codes('a ==hot== b\n')).toEqual(['unsupported-highlight@0']);
  });
  it('ignores code blocks', () => {
    expect(codes('```\n==x==\n> [!BAD]\n```\n')).toEqual([]);
  });
  it('every diagnostic carries severity and source', () => {
    expect(lintMarkdown('a ==b==\n')[0]).toMatchObject({ source: 'flow-markdown', severity: 'warning' });
  });
});

describe('syntax registry', () => {
  it('has unique ids and generated docs list every entry', () => {
    const ids = SYNTAX.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
    const docs = syntaxDocs();
    for (const s of SYNTAX) expect(docs).toContain(s.example.split('\n')[0]);
  });
});
