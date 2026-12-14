export {};
/** Boots the settings page against a fake host and exercises rows, search, auto-save and the Doctor page. */
const sent: any[] = [];
const msg = (data: any) => window.dispatchEvent(new MessageEvent('message', { data }));
const VALUES = { theme: 'light', themeFamily: 'flow', editorZoomLevel: 1, editorWidth: 1920, tocMaxDepth: 3, codeBlockWrap: true, preserveHtmlComments: true, showSelectionToolbar: false, presentationDividerType: 'hr', presentationFontSize: 1, presentationPageWidthPct: 100, mediaPathBase: 'sameNameFolder', mediaPath: 'media', 'imageResize.skipWarning': false, chromePath: '', 'tools.markitdownPath': '', 'indexer.enabled': true, 'linkGuardian.autoFixOnRename': true, 'linkGuardian.warnOnDelete': true, 'linkGuardian.headingRenameRepair': true, 'linkGuardian.ignore': 'node_modules\ndist', 'tools.d2Path': '', 'tools.dotPath': '', 'pdf.preRenderPages': 3 };

describe('settings page', () => {
  beforeAll(async () => {
    document.body.innerHTML = '<div id="root"></div>';
    (global as any).acquireVsCodeApi = () => ({ postMessage: (m: any) => sent.push(m) });
    await import('../src/settings/main');
    msg({ type: 'STATE', values: VALUES, workspaceModified: ['theme'] });
  });

  it('announces READY and shows the left nav with the documented pages', () => {
    expect(sent[0]).toEqual({ type: 'READY' });
    expect([...document.querySelectorAll('.settings-nav-item')].map((b) => b.textContent)).toEqual(['Editor', 'Media', 'Export', 'Index (graph)', 'MCP', 'Doctor']);
  });
  it('renders a row per setting with label, help and a "Modified in Workspace" chip', () => {
    const row = document.querySelector('[data-key="theme"]')!;
    expect(row.textContent).toContain('Mode');
    expect(row.textContent).toContain('Modified in Workspace');
    expect(document.querySelectorAll('.setting-row').length).toBe(11);
  });
  it('auto-saves a toggle with no Save button', () => {
    const sw = document.querySelector('[data-key="codeBlockWrap"] .ui-switch') as HTMLElement;
    sw.click();
    expect(sent.pop()).toEqual({ type: 'SET', key: 'codeBlockWrap', value: false });
    expect(document.querySelector('button.primary')).toBeNull();
  });
  it('uses a segmented control for the mode and saves the choice', () => {
    const dark = [...document.querySelectorAll('[data-key="theme"] [role="radio"]')].find((b) => b.textContent === 'Dark') as HTMLElement;
    dark.click();
    expect(sent.pop()).toEqual({ type: 'SET', key: 'theme', value: 'dark' });
  });
  it('shows a Saved tick after the host confirms', () => {
    msg({ type: 'SAVED', key: 'codeBlockWrap' });
    expect(document.getElementById('tick-codeBlockWrap')!.classList.contains('on')).toBe(true);
  });
  it('resets a setting to its default', () => {
    (document.querySelector('[data-key="editorWidth"] [aria-label^="Reset"]') as HTMLElement).click();
    expect(sent.pop()).toEqual({ type: 'SET', key: 'editorWidth', value: 1920 });
  });
  it('searches across pages and says when nothing matches', () => {
    const q = document.querySelector('.settings-main input') as HTMLInputElement;
    q.value = 'chrome';
    q.dispatchEvent(new Event('input'));
    expect(document.querySelector('.settings-title')!.textContent).toBe('Search results');
    expect([...document.querySelectorAll('.setting-row')].map((r) => (r as HTMLElement).dataset.key)).toEqual(['chromePath']);
    (document.querySelector('.settings-main input') as HTMLInputElement).value = 'zzzzzz';
    (document.querySelector('.settings-main input') as HTMLInputElement).dispatchEvent(new Event('input'));
    expect(document.querySelector('.ui-empty')!.textContent).toContain('No settings match');
  });
  it('Doctor lists each tool with a status badge (text, not colour alone) and can re-run', () => {
    msg({ type: 'DOCTOR', checks: [{ id: 'git', label: 'Git (Save to Git)', ok: true, detail: 'git version 2.50' }, { id: 'd2', label: 'd2 (D2 diagrams)', ok: false, detail: 'Not found on PATH.' }] });
    (document.querySelector('.settings-main input') as HTMLInputElement).value = '';
    (document.querySelector('.settings-main input') as HTMLInputElement).dispatchEvent(new Event('input'));
    ([...document.querySelectorAll('.settings-nav-item')].find((b) => b.textContent === 'Doctor') as HTMLElement).click();
    const badges = [...document.querySelectorAll('.settings-main .ui-badge')].map((b) => b.textContent);
    expect(badges).toEqual(['Ready', 'Missing']);
    ([...document.querySelectorAll('.settings-main button')].find((b) => b.textContent === 'Re-run') as HTMLElement).click();
    expect(sent.pop()).toEqual({ type: 'RUN', command: 'doctor' });
  });
});
