/** Boots the real webview entry against a fake VS Code API and checks the end-to-end message flow. */
jest.mock('mermaid', () => ({ __esModule: true, default: { initialize: jest.fn(), render: jest.fn(async () => ({ svg: '<svg id="fake"></svg>' })) } }));

const SHELL = `<div id="toolbar"></div>
<div id="find"><input id="find-q"><input id="find-r"><button id="find-next"></button><button id="find-all"></button><span id="find-count"></span><button id="find-close"></button></div>
<div id="linkbar"><input id="link-url"><button id="link-ok"></button><button id="link-remove"></button><button id="link-close"></button></div>
<div id="layout"><nav id="outline"></nav><div id="editor"></div></div><div id="status"></div>`;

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
    expect(document.getElementById('status')!.textContent).toMatch(/words/);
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

  it('has block action buttons in the toolbar', () => {
    const titles = [...document.querySelectorAll('#toolbar button')].map((b) => (b as HTMLElement).title);
    for (const t of ['Duplicate block', 'Move block up', 'Delete block', 'Clear formatting', 'Remove hard line breaks']) expect(titles).toContain(t);
  });
});
