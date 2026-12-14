import * as vega from 'vega';
import { compile } from 'vega-lite';

export type VegaResult = { ok: true; svg: string } | { ok: false; error: string };

/** True if anything in the spec could make a network request: any url key, or any string that is an http(s) or protocol-relative URL. */
const hasRemote = (x: unknown): boolean =>
  typeof x === 'string'
    ? /^\s*(?:https?:)?\/\//i.test(x)
    : !!x && typeof x === 'object' && Object.entries(x as object).some(([k, v]) => (k === 'url' && v !== '' && v !== null && v !== undefined) || hasRemote(v));

/** Renders a Vega-Lite spec (JSON text) to SVG. Remote data is refused: diagrams never touch the network. */
export async function vegaLiteToSvg(source: string): Promise<VegaResult> {
  let spec: any;
  try {
    spec = JSON.parse(source);
  } catch (e) {
    return { ok: false, error: `Invalid JSON: ${(e as Error).message}` };
  }
  if (hasRemote(spec)) return { ok: false, error: 'Remote data (url) is not allowed; embed values or use a local file.' };
  try {
    const view = new vega.View(vega.parse(compile(spec).spec), { renderer: 'none' });
    return { ok: true, svg: await view.toSVG() };
  } catch (e) {
    return { ok: false, error: (e as Error).message.split('\n')[0] };
  }
}
