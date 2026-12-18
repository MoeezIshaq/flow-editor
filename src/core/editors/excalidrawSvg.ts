const OPEN = '<!-- flow-excalidraw:';
const CLOSE = ' flow-excalidraw -->';
const RE = /<!-- flow-excalidraw:([A-Za-z0-9+/=]*) flow-excalidraw -->/;

// btoa/atob exist in both the extension host and the webview; Node's Buffer does not exist in the webview.
const toB64 = (s: string): string => btoa(unescape(encodeURIComponent(s)));
const fromB64 = (b: string): string => decodeURIComponent(escape(atob(b)));

/** Stores the scene (base64 JSON, so it can never terminate the comment) inside the SVG, which still renders anywhere. */
export function embedScene(svg: string, scene: unknown): string {
  const b64 = toB64(JSON.stringify(scene));
  const clean = svg.replace(new RegExp(RE.source, 'g'), '');
  return clean.replace(/<\/svg>\s*$/, `${OPEN}${b64}${CLOSE}</svg>`);
}

export function extractScene(svg: string): unknown | null {
  const m = RE.exec(svg);
  return m ? JSON.parse(fromB64(m[1])) : null;
}
