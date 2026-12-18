import * as pdfjs from 'pdfjs-dist';
import 'pdfjs-dist/web/pdf_viewer.css';

export type FileAction = 'openExternal' | 'saveCopy' | 'reveal' | 'openText';
type Zoom = 'auto' | 'page-width' | 'page-fit' | number;

const ZOOMS: [string, Zoom][] = [['Automatic', 'auto'], ['Page fit', 'page-fit'], ['Page width', 'page-width'], ['50%', 0.5], ['75%', 0.75], ['100%', 1], ['125%', 1.25], ['150%', 1.5], ['200%', 2], ['300%', 3], ['400%', 4]];
const cod = (n: string) => `<span class="codicon codicon-${n}" aria-hidden="true"></span>`;
const h = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => { const e = document.createElement(tag); if (cls) e.className = cls; if (text) e.textContent = text; return e; };

/** Native-style PDF viewer: toolbar, thumbnails and outline sidebar, zoom, rotate, find, document info. */
export async function mountPdf(root: HTMLElement, base64: string, workerUri: string, _preRender: number, act: (a: FileAction) => void = () => {}): Promise<void> {
  pdfjs.GlobalWorkerOptions.workerSrc = workerUri;
  root.innerHTML = '';
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  let doc: pdfjs.PDFDocumentProxy;
  try { doc = await pdfjs.getDocument({ data: bytes }).promise; } catch (e) {
    root.append(h('div', 'fv-error', `This PDF could not be opened: ${(e as Error).message}`));
    return;
  }

  // ---------- skeleton ----------
  const app = h('div', 'pv'); root.append(app);
  const bar = h('div', 'pv-toolbar'); const body = h('div', 'pv-body');
  const side = h('aside', 'pv-side'); const scroller = h('div', 'pv-scroll'); const pagesEl = h('div', 'pv-pages'); scroller.append(pagesEl);
  body.append(side, scroller); app.append(bar, body);

  const btn = (icon: string, title: string, run: () => void, cls = '') => { const b = h('button', `pv-btn ${cls}`); b.innerHTML = cod(icon); b.title = title; b.setAttribute('aria-label', title); b.onclick = run; return b; };
  const sep = () => h('span', 'pv-sep');
  const pageInput = h('input', 'pv-page'); pageInput.type = 'text'; pageInput.value = '1'; pageInput.setAttribute('aria-label', 'Page number');
  const pageCount = h('span', 'pv-count', `of ${doc.numPages}`);
  const zoomSel = h('select', 'pv-select'); zoomSel.setAttribute('aria-label', 'Zoom');
  ZOOMS.forEach(([l, v]) => zoomSel.add(new Option(l, String(v))));

  let zoom: Zoom = 'auto', rotation = 0, current = 1, scale = 1;
  const sideBtn = btn('layout-sidebar-left', 'Toggle sidebar', () => { app.classList.toggle('no-side'); sideBtn.setAttribute('aria-pressed', String(!app.classList.contains('no-side'))); void relayout(); });
  sideBtn.setAttribute('aria-pressed', 'true');
  const findBtn = btn('search', 'Find in document (Ctrl/Cmd+F)', () => toggleFind());
  bar.append(
    sideBtn, sep(),
    btn('chevron-up', 'Previous page', () => go(current - 1)), btn('chevron-down', 'Next page', () => go(current + 1)), pageInput, pageCount, sep(),
    btn('zoom-out', 'Zoom out', () => stepZoom(-1)), btn('zoom-in', 'Zoom in', () => stepZoom(1)), zoomSel, sep(),
    btn('redo', 'Rotate clockwise', () => { rotation = (rotation + 90) % 360; void relayout(); }), findBtn,
    h('span', 'pv-grow'),
    btn('info', 'Document properties', () => showInfo()), btn('save', 'Save a copy', () => act('saveCopy')), btn('link-external', 'Open in default app (to print or share)', () => act('openExternal')),
  );

  // find bar
  const find = h('div', 'pv-find');
  const q = h('input', 'pv-find-input'); q.placeholder = 'Find in document'; q.setAttribute('aria-label', 'Find in document');
  const fcount = h('span', 'pv-find-count');
  find.append(q, fcount, btn('arrow-up', 'Previous match', () => step(-1)), btn('arrow-down', 'Next match', () => step(1)), btn('close', 'Close find', () => toggleFind(false)));
  scroller.parentElement!.append(find);

  // ---------- pages ----------
  const first = await doc.getPage(1);
  const wraps: HTMLDivElement[] = [];
  const rendered = new Map<number, { cancel: () => void }>();
  const viewportOf = (page: pdfjs.PDFPageProxy, s: number) => page.getViewport({ scale: s, rotation: (page.rotate + rotation) % 360 });
  function computeScale(): number {
    const v = viewportOf(first, 1);
    const w = scroller.clientWidth - 32 || 800, hgt = scroller.clientHeight - 32 || 600;
    if (typeof zoom === 'number') return zoom;
    if (zoom === 'page-width') return Math.max(0.25, w / v.width);
    if (zoom === 'page-fit') return Math.max(0.25, Math.min(w / v.width, hgt / v.height));
    return Math.max(0.5, Math.min(1.5, w / v.width)); // automatic
  }

  async function renderPage(n: number): Promise<void> {
    const wrap = wraps[n - 1];
    if (!wrap || wrap.dataset.rendered === `${scale}:${rotation}`) return;
    rendered.get(n)?.cancel();
    const page = await doc.getPage(n);
    const vp = viewportOf(page, scale);
    const dpr = window.devicePixelRatio || 1;
    const canvas = h('canvas', 'pv-canvas');
    canvas.width = Math.floor(vp.width * dpr); canvas.height = Math.floor(vp.height * dpr);
    canvas.style.width = `${vp.width}px`; canvas.style.height = `${vp.height}px`;
    const text = h('div', 'textLayer');
    wrap.style.setProperty('--scale-factor', String(scale)); wrap.style.setProperty('--total-scale-factor', String(scale));
    const task = page.render({ canvas, canvasContext: canvas.getContext('2d')!, viewport: vp, transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined });
    rendered.set(n, { cancel: () => task.cancel() });
    try { await task.promise; } catch { return; } // cancelled by a newer zoom
    wrap.replaceChildren(canvas, text);
    wrap.dataset.rendered = `${scale}:${rotation}`;
    try {
      const tl = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: vp });
      await tl.render();
      hits(n, tl);
    } catch { /* text layer is optional */ }
  }

  const io = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) void renderPage(Number((e.target as HTMLElement).dataset.page)); }, { root: scroller, rootMargin: '800px 0px' });
  async function relayout(): Promise<void> {
    const anchor = current;
    scale = computeScale();
    zoomSel.value = String(zoom);
    if (![...zoomSel.options].some((o) => o.value === String(zoom))) zoomSel.add(new Option(`${Math.round(scale * 100)}%`, String(zoom)));
    for (let n = 1; n <= doc.numPages; n++) {
      const page = n === 1 ? first : await doc.getPage(n);
      const vp = viewportOf(page, scale);
      let w = wraps[n - 1];
      if (!w) { w = h('div', 'pv-page-wrap'); w.dataset.page = String(n); wraps[n - 1] = w; pagesEl.append(w); io.observe(w); }
      w.style.width = `${vp.width}px`; w.style.height = `${vp.height}px`;
      if (w.dataset.rendered !== `${scale}:${rotation}`) { w.replaceChildren(); delete w.dataset.rendered; }
    }
    go(anchor, false);
    for (let n = 1; n <= doc.numPages; n++) { const r = wraps[n - 1].getBoundingClientRect(), s = scroller.getBoundingClientRect(); if (r.bottom > s.top - 800 && r.top < s.bottom + 800) void renderPage(n); }
  }
  function go(n: number, smooth = true): void {
    n = Math.max(1, Math.min(doc.numPages, Math.round(n) || 1));
    current = n; pageInput.value = String(n);
    wraps[n - 1]?.scrollIntoView({ block: 'start', behavior: smooth ? 'smooth' : 'auto' });
    markThumb();
  }
  function stepZoom(dir: 1 | -1): void {
    const levels = ZOOMS.map(([, v]) => v).filter((v): v is number => typeof v === 'number');
    zoom = dir > 0 ? (levels.find((l) => l > scale + 0.01) ?? levels[levels.length - 1]) : ([...levels].reverse().find((l) => l < scale - 0.01) ?? levels[0]);
    void relayout();
  }
  zoomSel.onchange = () => { const v = zoomSel.value; zoom = v === 'auto' || v === 'page-fit' || v === 'page-width' ? v : Number(v); void relayout(); };
  pageInput.onkeydown = (e) => { if (e.key === 'Enter') go(Number(pageInput.value)); };
  pageInput.onfocus = () => pageInput.select();
  scroller.addEventListener('scroll', () => {
    const mid = scroller.getBoundingClientRect().top + scroller.clientHeight / 3;
    let best = 1;
    for (let i = 0; i < wraps.length; i++) if (wraps[i].getBoundingClientRect().top <= mid) best = i + 1;
    if (best !== current) { current = best; if (document.activeElement !== pageInput) pageInput.value = String(best); markThumb(); }
  }, { passive: true });
  scroller.addEventListener('wheel', (e) => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); stepZoom(e.deltaY < 0 ? 1 : -1); } }, { passive: false });
  new ResizeObserver(() => { if (zoom === 'auto' || zoom === 'page-width' || zoom === 'page-fit') void relayout(); }).observe(scroller);

  // ---------- sidebar: thumbnails and outline ----------
  const tabs = h('div', 'pv-tabs'); const thumbs = h('div', 'pv-thumbs'); const outline = h('div', 'pv-outline');
  const tabThumbs = h('button', 'pv-tab on', 'Pages'); const tabOutline = h('button', 'pv-tab', 'Outline');
  tabs.append(tabThumbs, tabOutline); side.append(tabs, thumbs, outline);
  const showTab = (t: 'thumbs' | 'outline') => { tabThumbs.classList.toggle('on', t === 'thumbs'); tabOutline.classList.toggle('on', t === 'outline'); thumbs.style.display = t === 'thumbs' ? '' : 'none'; outline.style.display = t === 'outline' ? '' : 'none'; };
  tabThumbs.onclick = () => showTab('thumbs'); tabOutline.onclick = () => showTab('outline'); showTab('thumbs');
  const thumbEls: HTMLElement[] = [];
  const tio = new IntersectionObserver(async (entries) => {
    for (const e of entries) {
      if (!e.isIntersecting) continue;
      const el = e.target as HTMLElement; tio.unobserve(el);
      const page = await doc.getPage(Number(el.dataset.page));
      const vp0 = page.getViewport({ scale: 1 }); const vp = page.getViewport({ scale: 112 / vp0.width });
      const c = h('canvas'); c.width = vp.width; c.height = vp.height; c.style.width = `${vp.width}px`; c.style.height = `${vp.height}px`;
      el.prepend(c);
      await page.render({ canvas: c, canvasContext: c.getContext('2d')!, viewport: vp }).promise;
    }
  }, { root: side, rootMargin: '300px' });
  for (let n = 1; n <= doc.numPages; n++) {
    const t = h('button', 'pv-thumb'); t.dataset.page = String(n); t.setAttribute('aria-label', `Page ${n}`);
    const pv = first.getViewport({ scale: 1 }); t.style.minHeight = `${Math.round(112 * pv.height / pv.width) + 24}px`;
    t.append(h('span', 'pv-thumb-n', String(n))); t.onclick = () => go(n);
    thumbs.append(t); thumbEls.push(t); tio.observe(t);
  }
  function markThumb(): void { thumbEls.forEach((t, i) => t.classList.toggle('on', i + 1 === current)); thumbEls[current - 1]?.scrollIntoView?.({ block: 'nearest' }); }
  void doc.getOutline().then((items) => {
    if (!items?.length) { outline.append(h('div', 'pv-empty', 'This document has no outline.')); return; }
    const draw = (list: typeof items, into: HTMLElement) => {
      for (const it of list) {
        const row = h('button', 'pv-outline-item', it.title);
        row.onclick = async () => {
          try {
            const dest = typeof it.dest === 'string' ? await doc.getDestination(it.dest) : it.dest;
            if (dest) go((await doc.getPageIndex(dest[0])) + 1);
          } catch { /* unresolvable destination */ }
        };
        into.append(row);
        if (it.items?.length) { const sub = h('div', 'pv-outline-sub'); draw(it.items, sub); into.append(sub); }
      }
    };
    draw(items, outline);
  });

  // ---------- find ----------
  const texts: string[] = [];
  let matches: { page: number; nth: number }[] = []; let active = -1; let query = '';
  async function pageText(n: number): Promise<string> {
    if (texts[n - 1] === undefined) { const c = await (await doc.getPage(n)).getTextContent(); texts[n - 1] = c.items.map((i) => ('str' in i ? i.str : '')).join(' '); }
    return texts[n - 1];
  }
  function toggleFind(on = !find.classList.contains('on')): void {
    find.classList.toggle('on', on); findBtn.setAttribute('aria-pressed', String(on));
    if (on) { q.focus(); q.select(); } else { q.value = ''; void search(''); }
  }
  async function search(text: string): Promise<void> {
    query = text.trim().toLowerCase(); matches = []; active = -1;
    if (query) {
      for (let n = 1; n <= doc.numPages; n++) {
        const t = (await pageText(n)).toLowerCase();
        for (let i = t.indexOf(query), k = 0; i >= 0; i = t.indexOf(query, i + query.length), k++) matches.push({ page: n, nth: k });
      }
    }
    fcount.textContent = query ? (matches.length ? `${matches.length} match${matches.length === 1 ? '' : 'es'}` : 'No matches') : '';
    wraps.forEach((w, i) => { if (w.dataset.rendered) void applyHits(i + 1); });
    if (matches.length) step(1);
  }
  const textLayers = new Map<number, pdfjs.TextLayer>();
  function hits(n: number, tl: pdfjs.TextLayer): void { textLayers.set(n, tl); void applyHits(n); }
  async function applyHits(n: number): Promise<void> {
    const tl = textLayers.get(n); const wrap = wraps[n - 1];
    const layer = wrap?.querySelector('.textLayer'); if (!tl || !layer) return;
    layer.querySelectorAll('mark.pv-hit').forEach((m) => m.replaceWith(document.createTextNode(m.textContent ?? '')));
    layer.normalize();
    if (!query) return;
    let nth = 0;
    for (const div of tl.textDivs) {
      const s = div.textContent ?? ''; const low = s.toLowerCase();
      if (!low.includes(query)) continue;
      div.textContent = '';
      let pos = 0;
      for (let i = low.indexOf(query); i >= 0; i = low.indexOf(query, pos)) {
        div.append(document.createTextNode(s.slice(pos, i)));
        const m = h('mark', 'pv-hit', s.slice(i, i + query.length)); m.dataset.nth = String(nth++); div.append(m);
        pos = i + query.length;
      }
      div.append(document.createTextNode(s.slice(pos)));
    }
    paintActive();
  }
  function paintActive(): void {
    pagesEl.querySelectorAll('.pv-hit.on').forEach((e) => e.classList.remove('on'));
    const m = matches[active]; if (!m) return;
    const el = wraps[m.page - 1]?.querySelector(`mark.pv-hit[data-nth="${m.nth}"]`);
    el?.classList.add('on'); el?.scrollIntoView({ block: 'center' });
  }
  function step(dir: 1 | -1): void {
    if (!matches.length) return;
    active = (active + dir + matches.length) % matches.length;
    fcount.textContent = `${active + 1} of ${matches.length}`;
    const m = matches[active];
    if (!wraps[m.page - 1].dataset.rendered) { go(m.page, false); setTimeout(paintActive, 400); } else paintActive();
  }
  let ft: ReturnType<typeof setTimeout> | undefined;
  q.oninput = () => { clearTimeout(ft); ft = setTimeout(() => void search(q.value), 150); };
  q.onkeydown = (e) => { if (e.key === 'Enter') step(e.shiftKey ? -1 : 1); else if (e.key === 'Escape') toggleFind(false); };
  document.addEventListener('keydown', (e) => {
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === 'f') { e.preventDefault(); toggleFind(true); }
    else if (mod && (e.key === '=' || e.key === '+')) { e.preventDefault(); stepZoom(1); }
    else if (mod && e.key === '-') { e.preventDefault(); stepZoom(-1); }
    else if (mod && e.key === '0') { e.preventDefault(); zoom = 'auto'; void relayout(); }
    else if (e.key === 'Home' && document.activeElement === document.body) go(1);
    else if (e.key === 'End' && document.activeElement === document.body) go(doc.numPages);
  });

  // ---------- document info ----------
  async function showInfo(): Promise<void> {
    const old = app.querySelector('.pv-info'); if (old) return void old.remove();
    const md = await doc.getMetadata().catch(() => null);
    const info = (md?.info ?? {}) as Record<string, unknown>;
    const card = h('div', 'pv-info');
    const rows: [string, string][] = [['Title', String(info.Title ?? '')], ['Author', String(info.Author ?? '')], ['Creator', String(info.Creator ?? '')], ['Producer', String(info.Producer ?? '')], ['PDF version', String(info.PDFFormatVersion ?? '')], ['Pages', String(doc.numPages)]];
    card.append(h('strong', '', 'Document properties'));
    for (const [k, v] of rows) if (v) { const r = h('div', 'pv-info-row'); r.append(h('span', '', k), h('span', '', v)); card.append(r); }
    card.append(btn('close', 'Close', () => card.remove(), 'pv-info-x'));
    app.append(card);
  }

  await relayout();
  markThumb();
}
