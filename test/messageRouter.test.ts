import { route, handlers, HostContext } from '../src/host/messageRouter';
import { WebviewToHost } from '../src/shared/messages';

const ctx = (text: string) => {
  const calls: string[] = [];
  const c: HostContext = {
    getText: () => text,
    replaceText: (n) => void calls.push('replace:' + n),
    postUpdate: (m) => void calls.push('update:' + m),
    exportDocument: async (f) => void calls.push('export:' + f),
    openLink: async (t) => void calls.push('open:' + t),
    saveImage: async (n) => void calls.push('image:' + n),
    runCommand: async (c) => void calls.push('cmd:' + c),
    previewLink: async () => {},
    stats: () => {},
    writeSheet: async (p) => void calls.push('write:' + p),
    createFile: async (k) => void calls.push('create:' + k),
    renderDiagram: async (id, l) => void calls.push(`render:${id}:${l}`),
    sheetData: async (pth) => void calls.push('sheet:' + pth),
    openAsText: async () => {},
  };
  return { c, calls };
};

describe('message router', () => {
  it('has a handler for every webview->host message type', () => {
    expect(Object.keys(handlers).sort()).toEqual(Object.values(WebviewToHost).sort());
  });
  it('READY sends the current document to the webview', async () => {
    const { c, calls } = ctx('# hi\n');
    await route({ type: 'READY' }, c);
    expect(calls).toEqual(['update:# hi\n']);
  });
  it('EDIT writes the markdown to the document', async () => {
    const { c, calls } = ctx('old');
    await route({ type: 'EDIT', markdown: 'new' }, c);
    expect(calls).toEqual(['replace:new']);
  });
  it('EXPORT_PAYLOAD hands the rendered document to the exporter', async () => {
    const { c, calls } = ctx('x');
    await route({ type: 'EXPORT_PAYLOAD', format: 'html', doc: {}, diagrams: {} }, c);
    expect(calls).toEqual(['export:html']);
  });
  it('RUN_COMMAND is forwarded to the host allow-list', async () => {
    const { c, calls } = ctx('x');
    await route({ type: 'RUN_COMMAND', command: 'save' }, c);
    expect(calls).toEqual(['cmd:save']);
  });
  it('CREATE_FILE, RENDER_DIAGRAM and SHEET_REQUEST reach the host', async () => {
    const { c, calls } = ctx('x');
    await route({ type: 'CREATE_FILE', kind: 'spreadsheet' }, c);
    await route({ type: 'RENDER_DIAGRAM', id: 4, lang: 'd2', source: 'a -> b' }, c);
    await route({ type: 'SHEET_REQUEST', path: 'data.xlsx' }, c);
    expect(calls).toEqual(['create:spreadsheet', 'render:4:d2', 'sheet:data.xlsx']);
  });
  it('SHEET_WRITE reaches the host', async () => {
    const { c, calls } = ctx('');
    await route({ type: 'SHEET_WRITE', path: 'a.xlsx', sheets: [{ name: 'S', rows: [['1']] }] }, c);
    expect(calls).toContain('write:a.xlsx');
  });
});
