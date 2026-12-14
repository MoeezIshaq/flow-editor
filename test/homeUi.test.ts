export {};
/** Boots the Flow Home sidebar against a fake host and checks its tabs, states and actions. */
const sent: any[] = [];
const msg = (data: any) => window.dispatchEvent(new MessageEvent('message', { data }));
const STATE = {
  hasFolder: true, noteOutside: false,
  note: { title: 'Plan', path: 'notes/plan.md', outgoing: 3, incoming: 2, problems: [{ target: 'ghost', reason: 'missing-file' }] },
  workspace: { notes: 12, broken: 7, orphans: 2, tags: 5, attention: Array.from({ length: 7 }, (_, i) => ({ from: `n${i}.md`, target: `t${i}`, reason: 'missing-file' })), recent: ['notes/plan.md'] },
  activity: { running: [{ label: 'Index', phase: 'Reading notes' }], problems: [{ text: 't0: file not found', path: 'n0.md' }], index: [{ label: 'Notes', value: '12' }] },
  strip: { tone: 'warn', text: '7 link problems need attention.' },
};

describe('flow home sidebar', () => {
  beforeAll(async () => {
    document.body.innerHTML = '<div id="root"></div>';
    (global as any).acquireVsCodeApi = () => ({ postMessage: (m: any) => sent.push(m) });
    await import('../src/home/main');
  });

  it('shows a loading state (aria-busy) until the host answers, and announces READY', () => {
    expect(sent[0]).toEqual({ type: 'READY' });
    expect(document.querySelector('[aria-busy="true"]')!.textContent).toContain('Loading');
  });
  it('has an icon-only tab bar with accessible names: Note, Workspace, Activity (no Marketplace)', () => {
    msg({ type: 'STATE', state: STATE });
    const tabs = [...document.querySelectorAll('.home-tab')];
    expect(tabs.map((t) => t.getAttribute('aria-label'))).toEqual(['Note', 'Workspace', 'Activity']);
    expect(tabs.every((t) => t.textContent === '' && t.querySelector('.codicon'))).toBe(true);
  });
  it('Note page shows the current note card, its link problems and connections', () => {
    const t = document.querySelector('.home-page')!.textContent!;
    expect(t).toContain('Plan'); expect(t).toContain('notes/plan.md'); expect(t).toContain('ghost'); expect(t).toContain('Outgoing links');
  });
  it('shows the live strip with a status dot and one line; clicking it opens Activity', () => {
    const strip = document.querySelector('.home-strip') as HTMLElement;
    expect(strip.textContent).toContain('7 link problems need attention.');
    expect(strip.querySelector('.status-dot.warn')).toBeTruthy();
    strip.click();
    expect(document.querySelector('.home-title')!.textContent).toBe('Activity');
    expect(document.querySelector('.ui-spinner')).toBeTruthy(); // running job
  });
  it('Workspace page: knowledge graph card, at most 5 attention rows then "Show all (N)", re-scan, create', () => {
    (document.querySelectorAll('.home-tab')[1] as HTMLElement).click();
    const page = document.querySelector('.home-page')!;
    expect(page.textContent).toContain('12 notes, 5 tags, 2 orphans');
    expect([...page.querySelectorAll('.home-row')].filter((r) => /^t\d/.test(r.textContent!)).length).toBe(5);
    expect([...page.querySelectorAll('button')].some((b) => b.textContent === 'Show all (7)')).toBe(true);
    ([...page.querySelectorAll('button')].find((b) => b.textContent === 'New note') as HTMLElement).click();
    expect(sent.pop()).toEqual({ type: 'NEW_NOTE' });
    ([...page.querySelectorAll('button')].find((b) => b.textContent === 'Rebuild') as HTMLElement).click();
    expect(sent.pop()).toEqual({ type: 'REBUILD' });
  });
  it('clicking a problem row opens that note', () => {
    (document.querySelectorAll('.home-tab')[2] as HTMLElement).click();
    (document.querySelector('.home-row:not(:has(.ui-spinner))') as HTMLElement).click();
    expect(sent.pop()).toEqual({ type: 'OPEN', path: expect.any(String) });
  });
  it('error state offers Retry', () => {
    msg({ type: 'ERROR', message: 'Index failed' });
    expect(document.querySelector('.ui-inline-error')!.textContent).toContain('Index failed');
    ([...document.querySelectorAll('.ui-inline-error button')][0] as HTMLElement).click();
    expect(sent.pop()).toEqual({ type: 'READY' });
  });
  it('empty states: no folder asks to open one; no note open lists recent', () => {
    msg({ type: 'STATE', state: { ...STATE, hasFolder: false } });
    (document.querySelectorAll('.home-tab')[0] as HTMLElement).click();
    expect(document.querySelector('.home-page')!.textContent).toContain('Open a folder');
    msg({ type: 'STATE', state: { ...STATE, note: null } });
    expect(document.querySelector('.home-page')!.textContent).toContain('No note open');
  });
});
