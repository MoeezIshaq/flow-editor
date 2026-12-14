import { PAGES, LABELS, pageOf, matchesSearch } from '../src/shared/settingsPages';
import { SETTINGS } from '../src/shared/settingsRegistry';

describe('settings pages', () => {
  it('puts every registry setting on exactly one page and gives it a label and help text', () => {
    for (const key of Object.keys(SETTINGS)) {
      expect(PAGES.filter((p) => p.keys.includes(key)).length).toBe(1);
      expect(LABELS[key]).toBeTruthy();
      expect(LABELS[key].label).toBeTruthy();
      expect(LABELS[key].help).toBeTruthy();
    }
  });
  it('lists no settings that do not exist', () => {
    for (const p of PAGES) for (const k of p.keys) expect(Object.keys(SETTINGS)).toContain(k);
  });
  it('has the documented pages in order (AI, Integrations, Skills and Quick prompts are out of scope)', () => {
    expect(PAGES.map((p) => p.id)).toEqual(['editor', 'media', 'export', 'index', 'mcp', 'doctor']);
  });
  it('finds the page of a setting', () => {
    expect(pageOf('theme')).toBe('editor');
    expect(pageOf('chromePath')).toBe('export');
  });
  it('search matches label, help and key, case-insensitively', () => {
    expect(matchesSearch('themeFamily', 'THEME')).toBe(true);
    expect(matchesSearch('chromePath', 'pdf')).toBe(true);
    expect(matchesSearch('chromePath', 'zzzzz')).toBe(false);
    expect(matchesSearch('chromePath', '')).toBe(true);
  });
});
