import { openDocument, DocumentSession } from '../core/document';
import { HostToWebview, ToHost, ToWebview, WebviewToHost } from '../shared/messages';
import type { FlowSettings } from '../shared/settingsRegistry';

declare function acquireVsCodeApi(): { postMessage(m: ToHost): void };
const vscode = acquireVsCodeApi();
const post = (m: ToHost) => vscode.postMessage(m);

let session: DocumentSession | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let lastSent: string | undefined;
let sourceMode = false;

let baseUri = '';
const resolveImageSrc = (src: string) =>
  /^([a-z][a-z0-9+.-]*:|\/\/|#)/i.test(src) ? src : `${baseUri}/${encodeURI(src.replace(/^\.\//, ''))}`;

function load(markdown: string): void {
  clearTimeout(timer);
  lastSent = undefined;
  session?.editor.destroy();
  const el = document.getElementById('editor')!;
  el.innerHTML = '';
  session = openDocument(markdown, el, { resolveImageSrc });
  session.editor.on('update', () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      lastSent = session!.serialize();
      post({ type: WebviewToHost.EDIT, markdown: lastSent });
    }, 300);
  });
  renderToolbar();
}

type Cmd = [label: string, title: string, run: () => void];
function renderToolbar(): void {
  const e = session!.editor;
  const chain = () => e.chain().focus();
  const cmds: Cmd[] = [
    ['B', 'Bold', () => chain().toggleBold().run()],
    ['I', 'Italic', () => chain().toggleItalic().run()],
    ['U', 'Underline', () => chain().toggleUnderline().run()],
    ['S', 'Strikethrough', () => chain().toggleStrike().run()],
    ['`', 'Inline code', () => chain().toggleCode().run()],
    ['H1', 'Heading 1', () => chain().toggleHeading({ level: 1 }).run()],
    ['H2', 'Heading 2', () => chain().toggleHeading({ level: 2 }).run()],
    ['H3', 'Heading 3', () => chain().toggleHeading({ level: 3 }).run()],
    ['•', 'Bullet list', () => chain().toggleBulletList().run()],
    ['1.', 'Numbered list', () => chain().toggleOrderedList().run()],
    ['☑', 'Task list', () => chain().toggleTaskList().run()],
    ['❝', 'Quote', () => chain().toggleBlockquote().run()],
    ['{ }', 'Code block', () => chain().toggleCodeBlock().run()],
    ['―', 'Divider', () => chain().setHorizontalRule().run()],
    ['▦', 'Table', () => chain().insertTable({ rows: 3, cols: 2, withHeaderRow: true }).run()],
    ['</>', 'Toggle source', () => toggleSource()],
    ['↶', 'Undo', () => chain().undo().run()],
    ['↷', 'Redo', () => chain().redo().run()],
  ];
  const bar = document.getElementById('toolbar')!;
  bar.innerHTML = '';
  for (const [label, title, run] of cmds) {
    const b = document.createElement('button');
    b.textContent = label;
    b.title = title;
    b.onmousedown = (ev) => ev.preventDefault();
    b.onclick = run;
    bar.appendChild(b);
  }
}

function applySettings(s: FlowSettings): void {
  const b = document.body;
  b.className = `${s.theme} theme-${s.themeFamily}`;
  b.style.setProperty('--flow-zoom', String(s.editorZoomLevel));
  b.style.setProperty('--flow-width', `${s.editorWidth}px`);
  b.classList.toggle('code-wrap', s.codeBlockWrap);
}

function toggleSource(): void {
  const host = document.getElementById('editor')!;
  if (!sourceMode) {
    const text = session ? session.serialize() : '';
    sourceMode = true;
    host.innerHTML = '';
    const ta = document.createElement('textarea');
    ta.id = 'source';
    ta.value = text;
    ta.oninput = () => {
      lastSent = ta.value;
      post({ type: WebviewToHost.EDIT, markdown: ta.value });
    };
    host.appendChild(ta);
    ta.focus();
  } else {
    const text = (document.getElementById('source') as HTMLTextAreaElement).value;
    sourceMode = false;
    load(text);
  }
}

window.addEventListener('message', (ev: MessageEvent<ToWebview>) => {
  const m = ev.data;
  if (m.type === HostToWebview.SETTINGS_UPDATE) applySettings(m.settings);
  else if (m.type === HostToWebview.UPDATE && m.markdown !== lastSent) {
    baseUri = m.baseUri;
    if (sourceMode) {
      const ta = document.getElementById('source') as HTMLTextAreaElement;
      if (ta.value !== m.markdown) ta.value = m.markdown;
    }
    else load(m.markdown);
  }
});
post({ type: WebviewToHost.READY });
