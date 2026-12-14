/** @jest-environment node */
import { vegaLiteToSvg } from '../src/core/editors/vega';

const spec = {
  data: { values: [{ a: 'A', b: 3 }, { a: 'B', b: 5 }] },
  mark: 'bar',
  encoding: { x: { field: 'a', type: 'nominal' }, y: { field: 'b', type: 'quantitative' } },
};

describe('vega-lite rendering', () => {
  it('renders a spec to svg', async () => {
    const r = await vegaLiteToSvg(JSON.stringify(spec));
    expect(r).toMatchObject({ ok: true });
    expect((r as any).svg).toContain('<svg');
  });
  it('reports invalid json clearly', async () => {
    expect(await vegaLiteToSvg('{ nope')).toMatchObject({ ok: false, error: expect.stringMatching(/json/i) });
  });
  it('reports an invalid spec instead of throwing', async () => {
    expect(await vegaLiteToSvg('{"mark":"nonsense"}')).toMatchObject({ ok: false });
  });
  it('refuses specs that load remote data', async () => {
    const r = await vegaLiteToSvg(JSON.stringify({ ...spec, data: { url: 'https://example.com/d.json' } }));
    expect(r).toMatchObject({ ok: false, error: expect.stringMatching(/remote|url/i) });
  });
});
