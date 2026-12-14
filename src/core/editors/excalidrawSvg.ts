const OPEN = '<!-- flow-excalidraw:';
const CLOSE = ' flow-excalidraw -->';
const RE = /<!-- flow-excalidraw:([A-Za-z0-9+/=]*) flow-excalidraw -->/;

/** Stores the scene (base64 JSON, so it can never terminate the comment) inside the SVG, which still renders anywhere. */
export function embedScene(svg: string, scene: unknown): string {
  const b64 = Buffer.from(JSON.stringify(scene), 'utf8').toString('base64');
  const clean = svg.replace(new RegExp(RE.source, 'g'), '');
  return clean.replace(/<\/svg>\s*$/, `${OPEN}${b64}${CLOSE}</svg>`);
}

export function extractScene(svg: string): unknown | null {
  const m = RE.exec(svg);
  return m ? JSON.parse(Buffer.from(m[1], 'base64').toString('utf8')) : null;
}
