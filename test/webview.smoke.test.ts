/** Boots the real webview entry against a fake VS Code API and checks the end-to-end message flow. */
jest.mock('mermaid', () => ({ __esModule: true, default: { initialize: jest.fn(), render: jest.fn(async () => ({ svg: '<svg id="fake"></svg>' })) } }));

import { SHELL_HTML as SHELL } from '../src/shared/shell';

const MD = '---\ntitle: T\n---\n\n# Hello Flow\n\nSome text.\n\n> [!WARNING]\n> Careful.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```mermaid\ngraph TD; A-->B;\n```\n';

const flush = () => new Promise((r) => setTimeout(r, 0));

describe('webview smoke', () => {
  const sent: any[] = [];
  beforeAll(async () => {
    document.body.innerHTML = SHELL;
    (global as any).acquireVsCodeApi = () => ({ postMessage: (m: any) => sent.push(m) });
    await import('../src/webview/main');
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'SETTINGS_UPDATE', settings: { theme: 'dark', themeFamily: 'flow', editorZoomLevel: 1.2, editorWidth: 1000, codeBlockWrap: true } } }));
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'UPDATE', markdown: MD, baseUri: 'vscode-webview://x' } }));
    await flush();
  });

  it('announces READY to the host', () => {
    expect(sent[0]).toEqual({ type: 'READY' });
  });
  it('renders heading, alert, table, frontmatter and mermaid', () => {
    const html = document.getElementById('editor')!.innerHTML;
    expect(html).toContain('<h1>Hello Flow</h1>');
    expect(html).toContain('data-alert="WARNING"');
    expect(html).toContain('<table');
    expect(html).toContain('data-frontmatter');
    expect(html).toContain('mermaid-preview');
  });
  it('fills the status bar and outline', () => {
    expect(document.getElementById('info')!.textContent).toMatch(/words • \d+ min read/);
    expect(document.getElementById('outline')!.textContent).toContain('Hello Flow');
  });
  it('applies settings to the body', () => {
    expect(document.body.className).toContain('dark');
    expect(document.body.style.getPropertyValue('--flow-zoom')).toBe('1.2');
  });
  it('sends a debounced EDIT that only appends when the user adds a paragraph', async () => {
    const editor = (document.querySelector('.ProseMirror') as any).editor;
    expect(editor).toBeTruthy();
    editor.commands.insertContentAt(editor.state.doc.content.size, { type: 'paragraph', content: [{ type: 'text', text: 'added' }] });
    await new Promise((r) => setTimeout(r, 450));
    const edit = sent.find((m) => m.type === 'EDIT');
    expect(edit).toBeTruthy();
    expect(edit.markdown.startsWith(MD.replace(/\n$/, ''))).toBe(true);
    expect(edit.markdown).toContain('added');
  });

  it('inserts an image the host saved', () => {
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'IMAGE_SAVED', src: 'plan/shot.png', alt: 'shot' } }));
    expect(document.getElementById('editor')!.innerHTML).toContain('shot.png');
  });

  it('asks the host to open a link on Cmd+click', () => {
    const editor = (document.querySelector('.ProseMirror') as any).editor;
    editor.commands.insertContentAt(editor.state.doc.content.size, { type: 'paragraph', content: [{ type: 'wikilink', attrs: { target: 'other', label: '' } }] });
    const el = document.querySelector('[data-target="other"]') as HTMLElement;
    el.dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true }));
    expect(sent.find((m) => m.type === 'OPEN_LINK')).toEqual({ type: 'OPEN_LINK', target: '[[other]]' });
  });

  it('has the reference toolbar', () => {
    const titles = [...document.querySelectorAll('#toolbar button')].map((b) => (b as HTMLElement).title);
    for (const t of ['Save', 'Toggle source', 'Undo', 'Redo', 'Bold (⌘B)', 'Italic (⌘I)', 'Underline (⌘U)', 'Highlight', 'Text colour', 'Bullet list', 'Task list', 'Quote', 'Code block', 'Link (⌘K)', 'Table', 'Insert', 'More actions']) expect(titles).toContain(t);
    expect(document.querySelector('#toolbar select')).toBeTruthy();
  });

  it('shows the Updated stamp, outline, properties and backlinks like the reference panel', async () => {
    const stamp = new Date(2026, 11, 14, 10, 35).getTime();
    window.dispatchEvent(new MessageEvent('message', { data: { type: 'UPDATE', markdown: MD, baseUri: 'x', updatedAt: stamp, backlinks: ['notes/other.md'] } }));
    await flush();
    expect(document.getElementById('info')!.textContent).toMatch(/^Updated: December 14, 2026 at 10:35 AM • \d+ words • \d+ min read$/);
    expect(document.getElementById('outline')!.textContent).toContain('Hello Flow');
    expect((document.querySelector('#props textarea') as HTMLTextAreaElement).value).toBe('title: T');
    expect(document.getElementById('links')!.textContent).toContain('notes/other');
    const tabs = [...document.querySelectorAll('#side-tabs button')].map((b) => (b as HTMLElement).title);
    expect(tabs).toEqual(['Outline', 'Properties', 'Links', 'Graph', 'Comments', 'Issues']);
  });

  it('switches panes and closes the panel', () => {
    (document.querySelectorAll('#side-tabs button')[5] as HTMLElement).click();
    expect(document.querySelector('.pane.on')!.getAttribute('data-pane')).toBe('issues');
    (document.getElementById('side-close') as HTMLElement).click();
    expect(document.getElementById('side')!.classList.contains('closed')).toBe(true);
  });
});
