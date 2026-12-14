import { relativeMediaPath, uniqueName } from '../src/core/media';

describe('media saving helpers', () => {
  it('computes the markdown path from the document to the saved image', () => {
    expect(relativeMediaPath('/ws/notes/plan.md', '/ws/notes/plan/shot.png')).toBe('plan/shot.png');
    expect(relativeMediaPath('/ws/notes/plan.md', '/ws/media/shot.png')).toBe('../media/shot.png');
  });
  it('never overwrites: adds a numeric suffix', () => {
    expect(uniqueName('shot.png', new Set())).toBe('shot.png');
    expect(uniqueName('shot.png', new Set(['shot.png', 'shot-1.png']))).toBe('shot-2.png');
  });
  it('flags oversize images', async () => {
    const { isOversize } = await import('../src/core/media');
    expect(isOversize(3 * 1024 * 1024)).toBe(true);
    expect(isOversize(100 * 1024)).toBe(false);
  });
});
