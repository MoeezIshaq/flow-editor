import Typography from '@tiptap/extension-typography';
import { openDocument } from '../core/document';
import { tabularToMarkdown } from '../core/paste';
import { documentStats } from '../core/stats';
import { COMMANDS } from '../shared/commands';
import { HostToWebview, ToWebview, WebviewToHost } from '../shared/messages';
import type { ExportFormat } from '../shared/messages';
import type { FlowSettings } from '../shared/settingsRegistry';
import './components/tooltip';
import { notify } from './components/notify';
import { hooks, runCommand } from './commandRuns';
import { openLinkDialog } from './dialogs';
import { FindHighlight, closeFindBar, openFindBar, wireFindBar } from './findbar';
import { showPreview, updateSelectionBar, updateSlash, updateSuggest } from './floating';
import { refreshInspector, renderTabs } from './inspector';
import { MermaidCodeBlock, renderDiagramsForExport } from './mermaidCodeBlock';
import { SpellCheck } from './spellcheck';
import { $, S, editor, post } from './state';
import { TocView } from './tocView';
import { FileCardView } from './fileCardView';
import { diagramResult, sheetResult } from './remote';
import { DIAGRAM_LANGS } from './mermaidCodeBlock';
import { layout, renderToolbar, setDirty } from './toolbar';

let timer: ReturnType<typeof setTimeout> | undefined;
let lastSent: string | undefined;

const resolveImageSrc = (src: string) => (/^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(src) ? src : `${S.baseUri}/${encodeURI(src.replace(/^\.\//, ''))}`);

function load(markdown: string): void {
  clearTimeout(timer);
  lastSent = undefined;
  S.session?.editor.destroy();
  const host = $('editor');
  host.innerHTML = '';
  S.session = openDocument(markdown, host, { resolveImageSrc, codeBlock: MermaidCodeBlock, overrides: [TocView, FileCardView], extra: [SpellCheck, Typography, FindHighlight], imageResize: true, tableResize: true });
  const e = S.session.editor;
  e.on('selectionUpdate', () => { updateSelectionBar(); updateSuggest(); });
  e.on('update', () => {
    S.updatedAt = Date.now();
    refreshInspector();
    updateSlash();
    updateSuggest();
    clearTimeout(timer);
    timer = setTimeout(() => {
      lastSent = S.session!.serialize();
      post({ type: WebviewToHost.EDIT, markdown: lastSent });
      const st = documentStats(lastSent);
      post({ type: WebviewToHost.STATS, words: st.words, readingMinutes: st.readingMinutes });
    }, 300);
  });
  renderToolbar();
  renderTabs();
  refreshInspector();
}
hooks.load = load;

function applySettings(s: FlowSettings): void {
  S.settings = s;
  const b = document.body;
  b.dataset.theme = s.theme;
  if (s.themeFamily === 'flow') delete b.dataset.flowTheme; else b.dataset.flowTheme = s.themeFamily;
  b.style.setProperty('--editor-zoom', String(s.editorZoomLevel));
  b.style.setProperty('--editor-width', `${s.editorWidth}px`);
  b.classList.toggle('code-wrap', s.codeBlockWrap);
  refreshInspector();
}

function toggleSource(): void {
  const host = $('editor');
  if (!S.sourceMode) {
    const text = S.session ? S.session.serialize() : '';
    S.sourceMode = true;
    host.innerHTML = '';
    const ta = document.createElement('textarea');
    ta.id = 'source';
    ta.value = text;
    ta.setAttribute('aria-label', 'Markdown source');
    ta.oninput = () => { lastSent = ta.value; post({ type: WebviewToHost.EDIT, markdown: ta.value }); };
    host.appendChild(ta);
    ta.focus();
  } else {
    const text = ($('source') as HTMLTextAreaElement).value;
    S.sourceMode = false;
    load(text);
  }
}
hooks.toggleSource = toggleSource;
hooks.openFind = openFindBar;
hooks.toggleInspector = () => { $('inspector').classList.toggle('closed'); renderToolbar(); layout(); };

async function exportNow(format: ExportFormat): Promise<void> {
  if (!S.session) return;
  const sources: { lang: string; src: string }[] = [];
  S.session.editor.state.doc.descendants((n) => { if (n.type.name === 'codeBlock' && DIAGRAM_LANGS.has(n.attrs.language)) sources.push({ lang: n.attrs.language, src: n.textContent }); });
  post({ type: WebviewToHost.EXPORT_PAYLOAD, format, doc: S.session.editor.getJSON(), diagrams: await renderDiagramsForExport(sources) });
}
hooks.exportDoc = (f) => void exportNow(f);

// ---------- images: pick, paste and drop save the file next to the document ----------
function uploadImages(files: FileList | File[] | null | undefined): boolean {
  const imgs = [...(files ?? [])].filter((f) => f.type.startsWith('image/'));
  for (const f of imgs) {
    const reader = new FileReader();
    reader.onload = () => post({ type: WebviewToHost.IMAGE_UPLOAD, name: f.name || `pasted-${Date.now()}.${f.type.split('/')[1] || 'png'}`, base64: String(reader.result).split(',')[1] ?? '' });
    reader.readAsDataURL(f);
  }
  return imgs.length > 0;
}
hooks.pickImage = () => { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = () => uploadImages(i.files); i.click(); };
document.addEventListener('paste', (ev) => {
  if (uploadImages(ev.clipboardData?.files)) return void ev.preventDefault();
  const md = S.session && !S.sourceMode ? tabularToMarkdown(ev.clipboardData?.getData('text/plain') ?? '') : null;
  if (md) { ev.preventDefault(); editor().commands.insertContent(md, { contentType: 'markdown' }); }
}, true);
const hint = document.createElement('div');
hint.className = 'ui-drop-hint';
document.body.appendChild(hint);
document.addEventListener('dragover', (ev) => { if (ev.dataTransfer?.types.includes('Files')) { ev.preventDefault(); hint.classList.add('on'); } });
document.addEventListener('dragleave', (ev) => { if (!ev.relatedTarget) hint.classList.remove('on'); });
document.addEventListener('drop', (ev) => { hint.classList.remove('on'); if (uploadImages(ev.dataTransfer?.files)) ev.preventDefault(); }, true);

// ---------- shortcuts the editor does not handle natively ----------
const CUSTOM = new Set(['link', 'find', 'duplicate-block', 'move-block-up', 'move-block-down', 'clear-formatting', 'copy-markdown', 'paste-markdown', 'block-properties', 'present', 'save-to-git']);
const keyOf = (e: KeyboardEvent): string => {
  const k = e.key === 'ArrowUp' ? 'Up' : e.key === 'ArrowDown' ? 'Down' : e.key.length === 1 ? e.key.toUpperCase() : e.key;
  return [e.metaKey || e.ctrlKey ? 'Mod' : '', e.shiftKey ? 'Shift' : '', e.altKey ? 'Alt' : '', k].filter(Boolean).join('+');
};
const SHORTCUTS = new Map(COMMANDS.filter((c) => c.shortcut && CUSTOM.has(c.id)).map((c) => [c.shortcut!, c.id]));
document.addEventListener('keydown', (ev) => {
  if (!S.session || S.sourceMode) return;
  const id = SHORTCUTS.get(keyOf(ev));
  if (!id) return;
  ev.preventDefault();
  runCommand(id);
});
void closeFindBar;

// Cmd/Ctrl+click opens links, wikilinks and file cards; a plain click edits.
document.addEventListener('click', (ev) => {
  const el = (ev.target as HTMLElement).closest('#editor a[href], #editor .wikilink, #editor .embed-card, #editor .file-card, #editor [data-target], #editor [data-path]') as HTMLElement | null;
  if (!el || !(ev.metaKey || ev.ctrlKey)) return;
  const target = el.getAttribute('href') ?? (el.dataset.target ? `[[${el.dataset.target}]]` : el.dataset.path);
  if (!target) return;
  ev.preventDefault();
  post({ type: WebviewToHost.OPEN_LINK, target });
});

// Double-click a drawing image (![](x.excalidraw.svg)) to edit it in Excalidraw.
document.addEventListener('dblclick', (ev) => {
  const img = (ev.target as HTMLElement).closest?.('#editor img') as HTMLImageElement | null;
  const m = img?.getAttribute('src')?.match(/^(.*\.excalidraw\.svg)/i);
  if (m) post({ type: WebviewToHost.OPEN_LINK, target: decodeURI(m[1].replace(S.baseUri + '/', '')) });
});

// ---------- host messages ----------
window.addEventListener('message', (ev: MessageEvent<ToWebview>) => {
  const m = ev.data;
  if (m.type === HostToWebview.SETTINGS_UPDATE) applySettings(m.settings);
  else if (m.type === HostToWebview.NOTES) S.noteNames = m.names;
  else if (m.type === HostToWebview.DIRTY) setDirty(m.dirty);
  else if (m.type === HostToWebview.DIAGRAM_RESULT) diagramResult(m.id, m.ok, m.svg, m.error);
  else if (m.type === HostToWebview.SHEET_DATA) sheetResult(m.path, m.data);
  else if (m.type === HostToWebview.FILE_CREATED) {
    const md = m.kind === 'spreadsheet' ? `\`\`\`spreadsheet\npath: ${m.path}\nname: ${m.name}\n\`\`\`\n` : `![${m.name}](${m.path})\n`;
    S.session?.editor.chain().focus().insertContent(md, { contentType: 'markdown' }).run();
  }
  else if (m.type === HostToWebview.PREVIEW) showPreview(m.target, m.preview);
  else if (m.type === HostToWebview.IMAGE_SAVED) {
    S.session?.editor.chain().focus().setImage({ src: m.src, alt: m.alt }).run();
    if (m.warning) notify({ tone: 'warning', message: m.warning });
  } else if (m.type === HostToWebview.EXPORT_REQUEST) void exportNow(m.format);
  else if (m.type === HostToWebview.UPDATE && m.markdown !== lastSent) {
    S.baseUri = m.baseUri; S.updatedAt = m.updatedAt; S.backlinks = m.backlinks ?? [];
    if (S.sourceMode) { const ta = $('source') as HTMLTextAreaElement; if (ta.value !== m.markdown) ta.value = m.markdown; }
    else load(m.markdown);
  }
});
wireFindBar();
void openLinkDialog;
post({ type: WebviewToHost.READY });
