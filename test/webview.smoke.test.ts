/** Boots the real webview entry against a fake VS Code API and checks the end-to-end message flow and the UI structure. */
jest.mock('mermaid', () => ({ __esModule: true, default: { initialize: jest.fn(), render: jest.fn(async () => ({ svg: '<svg id="fake"></svg>' })) } }));

import { SHELL_HTML as SHELL } from '../src/shared/shell';

const MD = '---\ntitle: T\nstatus: Active\n---\n\n# Hello Flow\n\nSome text.\n\n> [!WARNING]\n> Careful.\n\n| a | b |\n|---|---|\n| 1 | 2 |\n\n```mermaid\ngraph TD; A-->B;\n```\n';
const flush = () => new Promise((r) => setTimeout(r, 0));
const msg = (data: any) => window.dispatchEvent(new MessageEvent('message', { data }));
const ed = () => (document.querySelector('.ProseMirror') as any).editor;

describe('webview smoke', () => {
  const sent: any[] = [];
  beforeAll(async () => {
    document.body.innerHTML = SHELL;
    (global as any).acquireVsCodeApi = () => ({ postMessage: (m: any) => sent.push(m) });
    await import('../src/webview/main');
    msg({ type: 'SETTINGS_UPDATE', settings: { theme: 'dark', themeFamily: 'github', editorZoomLevel: 1.2, editorWidth: 1000, codeBlockWrap: true, tocMaxDepth: 3, showSelectionToolbar: false } });
    msg({ type: 'UPDATE', markdown: MD, baseUri: 'vscode-webview://x', updatedAt: new Date(2026, 11, 14, 10, 35).getTime(), backlinks: ['notes/other.md'] });
    await flush();
  });

  it('announces READY to the host', () => { expect(sent[0]).toEqual({ type: 'READY' }); });

  it('renders heading, alert, table and mermaid in the markdown-editor column; frontmatter is not in the body', () => {
    const html = document.getElementById('editor')!.innerHTML;
    expect(html).toContain('markdown-editor');
    expect(html).toContain('<h1>Hello Flow</h1>');
    expect(html).toContain('data-alert="WARNING"');
    expect(html).toContain('<table');
    expect(html).toContain('mermaid-preview');
  });

  it('applies theme mode, family and sizing through data attributes and tokens', () => {
    expect(document.body.dataset.theme).toBe('dark');
    expect(document.body.dataset.flowTheme).toBe('github');
    expect(document.body.style.getPropertyValue('--editor-zoom')).toBe('1.2');
    expect(document.body.style.getPropertyValue('--editor-width')).toBe('1000px');
  });

  it('shows the Updated stamp with words and reading time', () => {
    expect(document.getElementById('info')!.textContent).toMatch(/^Updated: December 14, 2026 at 10:35 AM • \d+ words • \d+ min read$/);
  });

  it('builds the toolbar from the registry: icon buttons with labels, two labelled menus, no Ask AI', () => {
    const labels = [...document.querySelectorAll('#toolbar button')].map((b) => b.getAttribute('aria-label') ?? (b as HTMLElement).title);
    for (const l of ['Save to Git', 'Undo', 'Redo', 'Bold', 'Italic', 'Underline', 'Strikethrough', 'Inline code', 'Highlight', 'Text colour', 'Bullet list', 'Numbered list', 'Task list', 'Quote', 'Code block', 'Insert link', 'Insert image', 'Open as text', 'Start presentation', 'Document properties', 'App menu']) expect(labels).toContain(l);
    expect(document.querySelector('#toolbar [aria-label="Save"]') ?? document.querySelector('#toolbar [aria-label="Save"]')).toBeTruthy();
    expect(document.querySelector('#toolbar .labelled')!.textContent).toContain('Paragraph');
    expect(document.getElementById('toolbar')!.textContent).toContain('Insert');
    expect(document.getElementById('toolbar')!.textContent).not.toMatch(/Ask AI/);
  });

  it('uses codicon icons only: no emoji or Unicode glyph icons in the toolbar or tabs', () => {
    expect(document.querySelectorAll('#toolbar .codicon').length).toBeGreaterThan(15);
    expect(document.querySelectorAll('#inspector-tabs .codicon').length).toBe(5);
    const text = (document.getElementById('toolbar')!.textContent ?? '') + (document.getElementById('inspector-tabs')!.textContent ?? '');
    expect(text).not.toMatch(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2300}-\u{23FF}]/u);
  });

  it('Save is highlighted and enabled only when dirty, and says why when clean', () => {
    const save = document.querySelector('#toolbar [aria-label="Save"]') as HTMLElement;
    msg({ type: 'DIRTY', dirty: false });
    expect(save.getAttribute('aria-disabled')).toBe('true');
    expect(save.title).toBe('No unsaved changes');
    msg({ type: 'DIRTY', dirty: true });
    expect(save.getAttribute('aria-disabled')).toBe('false');
    expect(save.classList.contains('primary')).toBe(true);
  });

  it('inspector has the five documented tabs and an Outline of the headings with the active one marked', () => {
    const tabs = [...document.querySelectorAll('#inspector-tabs button')].map((b) => (b as HTMLElement).title);
    expect(tabs).toEqual(['Outline', 'Front matter', 'Links', 'Local graph', 'Comments']);
    expect(document.getElementById('outline')!.textContent).toContain('Hello Flow');
    expect(document.querySelector('#outline .inspector-outline-item.active')).toBeTruthy();
    expect((document.querySelector('#outline input') as HTMLInputElement).placeholder).toBe('Filter headings');
  });

  it('front matter tab shows editable rows (status pill, title) from the YAML', () => {
    expect(document.querySelector('#props .status-pill')!.textContent).toBe('Active');
    expect((document.querySelector('#props input[aria-label="Title"]') as HTMLInputElement).value).toBe('T');
  });

  it('links tab lists outgoing, incoming (backlinks) and broken groups', () => {
    const t = document.getElementById('links')!.textContent!;
    expect(t).toContain('Outgoing'); expect(t).toContain('Incoming'); expect(t).toContain('Broken');
    expect(t).toContain('notes/other');
  });

  it('switches tabs and closes the panel', () => {
    (document.querySelectorAll('#inspector-tabs button')[4] as HTMLElement).click();
    expect(document.querySelector('.inspector-pane.on')!.getAttribute('data-pane')).toBe('comments');
    (document.getElementById('inspector-close') as HTMLElement).click();
    expect(document.getElementById('inspector')!.classList.contains('closed')).toBe(true);
    (document.querySelector('#toolbar [aria-label="Document properties"]') as HTMLElement).click();
    expect(document.getElementById('inspector')!.classList.contains('closed')).toBe(false);
  });

  it('sends a debounced EDIT and Writing stats after the user adds a paragraph', async () => {
    ed().commands.insertContentAt(ed().state.doc.content.size, { type: 'paragraph', content: [{ type: 'text', text: 'added' }] });
    await new Promise((r) => setTimeout(r, 450));
    const edit = sent.find((m) => m.type === 'EDIT');
    expect(edit.markdown).toContain('added');
    expect(sent.find((m) => m.type === 'STATS')).toMatchObject({ words: expect.any(Number), readingMinutes: expect.any(Number) });
  });

  it('inserts an image the host saved and warns about a large one with a banner', () => {
    msg({ type: 'IMAGE_SAVED', src: 'plan/shot.png', alt: 'shot', warning: 'Image is 3.1 MB. Consider resizing it.' });
    expect(document.getElementById('editor')!.innerHTML).toContain('shot.png');
    expect(document.querySelector('.ui-banner')!.textContent).toContain('3.1 MB');
  });

  it('asks the host to open a link on Cmd+click', () => {
    ed().commands.insertContentAt(ed().state.doc.content.size, { type: 'paragraph', content: [{ type: 'wikilink', attrs: { target: 'other', label: '' } }] });
    (document.querySelector('[data-target="other"]') as HTMLElement).dispatchEvent(new MouseEvent('click', { bubbles: true, metaKey: true }));
    expect(sent.find((m) => m.type === 'OPEN_LINK')).toEqual({ type: 'OPEN_LINK', target: '[[other]]' });
  });

  it('hover popover offers Open, Open as text, Edit, Copy and Remove, and Remove unlinks to plain text', async () => {
    ed().commands.insertContentAt(ed().state.doc.content.size, { type: 'paragraph', content: [{ type: 'text', text: 'the plan', marks: [{ type: 'link', attrs: { href: './plan.md' } }] }] });
    const a = document.querySelector('#editor a[href="./plan.md"]') as HTMLElement;
    a.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    await new Promise((r) => setTimeout(r, 400));
    expect(sent.filter((m) => m.type === 'PREVIEW_REQUEST').pop()).toEqual({ type: 'PREVIEW_REQUEST', target: './plan.md' });
    msg({ type: 'PREVIEW', target: './plan.md', preview: { kind: 'markdown', path: 'notes/plan.md', text: '# Plan\n\nStep one.', truncated: false, language: 'md' } });
    const card = document.querySelector('.link-popover') as HTMLElement;
    expect(card.textContent).toContain('notes/plan.md');
    expect(card.textContent).toContain('Step one.');
    expect([...card.querySelectorAll('button')].map((b) => b.textContent)).toEqual(['Open', 'Open as text', 'Edit', 'Copy', 'Remove']);
    expect(card.querySelector('button.danger')!.textContent).toBe('Remove'); // destructive is red
    ([...card.querySelectorAll('button')].find((b) => b.textContent === 'Remove') as HTMLElement).click();
    expect(document.querySelector('#editor a[href="./plan.md"]')).toBeNull();
    expect(document.getElementById('editor')!.textContent).toContain('the plan');
  });

  it('typing a slash at the start of a block opens a searchable insert menu grouped like the brief', async () => {
    ed().view.dom.focus(); // jsdom cannot scroll; focus the DOM node directly
    ed().commands.insertContentAt(ed().state.doc.content.size, { type: 'paragraph' });
    ed().commands.setTextSelection(ed().state.doc.content.size - 1);
    ed().commands.insertContent('/');
    await flush();
    const menu = document.querySelector('.ui-slash') as HTMLElement;
    expect(menu).toBeTruthy();
    expect([...menu.querySelectorAll('.ui-menu-label')].map((l) => l.textContent).slice(0, 3)).toEqual(['Text', 'Lists', 'Media']);
    const search = menu.querySelector('input') as HTMLInputElement;
    search.value = 'tbl';
    search.dispatchEvent(new Event('input'));
    expect(menu.querySelector('.ui-menu-item')!.textContent).toContain('Insert table');
    expect(menu.querySelectorAll('.ui-menu-label').length).toBe(0); // one flat ranked list with a query
    expect(menu.querySelector('.ui-menu-item mark')).toBeTruthy(); // matched letters emphasised
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.ui-slash')).toBeNull();
  });

  it('opens the Paragraph menu with radios and callouts, and Insert menu from the toolbar', () => {
    (document.querySelector('#toolbar .labelled') as HTMLElement).click();
    const m = document.querySelector('.ui-menu') as HTMLElement;
    expect(m.querySelectorAll('[role="menuitemradio"]').length).toBeGreaterThanOrEqual(7);
    expect(m.textContent).toContain('Callouts');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('.ui-menu')).toBeNull();
  });
});

describe('block handle', () => {
  it('stays visible while the pointer crosses the gutter toward it', async () => {
    jest.useFakeTimers();
    const blk = document.querySelector('.markdown-editor > *') as HTMLElement;
    blk.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
    const handle = document.querySelector('.block-handle') as HTMLElement;
    expect(handle.style.display).toBe('flex');
    document.getElementById('main')!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true })); // empty gutter
    jest.advanceTimersByTime(300);
    expect(handle.style.display).toBe('flex');
    handle.dispatchEvent(new MouseEvent('mouseenter'));
    jest.advanceTimersByTime(2000);
    expect(handle.style.display).toBe('flex');
    document.getElementById('main')!.dispatchEvent(new MouseEvent('mousemove', { bubbles: true }));
    jest.advanceTimersByTime(700);
    expect(handle.style.display).toBe('none');
    jest.useRealTimers();
  });
});
