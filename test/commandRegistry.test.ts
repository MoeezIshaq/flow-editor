import { COMMANDS, GROUP_ORDER, commandsFor, fuzzyMatch, formatShortcut, searchCommands, isDestructiveName } from '../src/shared/commands';

describe('command registry', () => {
  it('has unique ids and a known group for every command', () => {
    const ids = COMMANDS.map((c) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const c of COMMANDS) expect(GROUP_ORDER).toContain(c.group);
  });
  it('marks every destructive command as danger (delete/remove/clear/discard/revert/reject)', () => {
    for (const c of COMMANDS) {
      if (isDestructiveName(c.id) || isDestructiveName(c.label)) expect({ id: c.id, danger: !!c.danger }).toEqual({ id: c.id, danger: true });
    }
  });
  it('does not mark content-keeping commands as danger', () => {
    for (const id of ['paragraph', 'turn-into-paragraph', 'undo']) {
      const c = COMMANDS.find((x) => x.id === id);
      if (c) expect(c.danger).toBeFalsy();
    }
  });
  it('lists no AI, Jira or Confluence commands (out of scope)', () => {
    expect(COMMANDS.filter((c) => /(^|-)(ai|jira|confluence|agent)(-|$)/i.test(c.id)).map((c) => c.id)).toEqual([]);
  });
  it('gives every command an icon, a label and at least one surface', () => {
    for (const c of COMMANDS) { expect(c.icon).toBeTruthy(); expect(c.label).toBeTruthy(); expect(c.surfaces.length).toBeGreaterThan(0); }
  });
  it('orders a surface by group display order', () => {
    const groups = commandsFor('slash').map((c) => GROUP_ORDER.indexOf(c.group));
    expect([...groups].sort((a, b) => a - b)).toEqual(groups);
  });
  it('uses the documented shortcuts', () => {
    const sc = (id: string) => COMMANDS.find((c) => c.id === id)?.shortcut;
    expect(sc('bold')).toBe('Mod+B'); expect(sc('strike')).toBe('Mod+Shift+S'); expect(sc('inline-code')).toBe('Mod+E');
    expect(sc('highlight')).toBe('Mod+Shift+H'); expect(sc('link')).toBe('Mod+K'); expect(sc('find')).toBe('Mod+F');
    expect(sc('save')).toBe('Mod+S'); expect(sc('redo')).toBe('Mod+Shift+Z'); expect(sc('code-block')).toBe('Mod+Alt+C');
    expect(sc('bullet-list')).toBe('Mod+Shift+8'); expect(sc('numbered-list')).toBe('Mod+Shift+7'); expect(sc('task-list')).toBe('Mod+Shift+9');
    expect(sc('duplicate-block')).toBe('Mod+D'); expect(sc('save-to-git')).toBe('Mod+Alt+G'); expect(sc('present')).toBe('Mod+Shift+Alt+P');
  });
});

describe('shortcut rendering (one helper per OS)', () => {
  it('uses symbols on macOS and words elsewhere', () => {
    expect(formatShortcut('Mod+Shift+S', true)).toBe('⌘⇧S');
    expect(formatShortcut('Mod+Alt+G', true)).toBe('⌘⌥G');
    expect(formatShortcut('Mod+Shift+S', false)).toBe('Ctrl+Shift+S');
    expect(formatShortcut('Shift+Alt+Up', true)).toBe('⇧⌥↑');
  });
});

describe('fuzzy "skipped-letter" matching', () => {
  it('matches tbl against table and reports the matched letters', () => {
    expect(fuzzyMatch('tbl', 'Table')?.indexes).toEqual([0, 2, 3]);
  });
  it('is case-insensitive, requires every letter in order, and rejects non-matches', () => {
    expect(fuzzyMatch('HEAD', 'Heading 1')).not.toBeNull();
    expect(fuzzyMatch('zt', 'Table')).toBeNull();
    expect(fuzzyMatch('', 'Anything')).toEqual({ score: 0, indexes: [] });
  });
  it('ranks contiguous and prefix matches above scattered ones', () => {
    const a = fuzzyMatch('tab', 'Table')!, b = fuzzyMatch('tab', 'Task list about')!;
    expect(a.score).toBeLessThan(b.score);
  });
  it('searchCommands returns one flat ranked list', () => {
    const r = searchCommands('slash', 'tbl').map((c) => c.id);
    expect(r[0]).toBe('table');
  });
});
