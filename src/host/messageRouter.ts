import { ExportFormat, ToHost, WebviewToHost } from '../shared/messages';

export interface HostContext {
  getText(): string;
  replaceText(next: string): Thenable<unknown> | void;
  postUpdate(markdown: string): void;
  openLink(target: string): Promise<void>;
  saveImage(name: string, base64: string): Promise<void>;
  runCommand(command: string): Promise<void>;
  previewLink(target: string): Promise<void>;
  stats(words: number, readingMinutes: number): void;
  writeSheet(path: string, sheets: import('../core/editors/xlsx').Sheets): Promise<void>;
  createFile(kind: import('../core/editors/templates').NewFileKind, name?: string): Promise<void>;
  renderDiagram(id: number, lang: string, source: string): Promise<void>;
  sheetData(path: string): Promise<void>;
  openAsText(target: string): Promise<void>;
  exportDocument(format: ExportFormat, doc: unknown, diagrams: Record<string, string>): Promise<void>;
}

export type Handler<T extends ToHost = ToHost> = (msg: T, ctx: HostContext) => void | Promise<void>;
export type Handlers = { [K in ToHost['type']]: Handler<Extract<ToHost, { type: K }>> };

export const handlers: Handlers = {
  [WebviewToHost.READY]: (_m, ctx) => ctx.postUpdate(ctx.getText()),
  [WebviewToHost.EDIT]: async (m, ctx) => {
    await ctx.replaceText(m.markdown);
  },
  [WebviewToHost.SOURCE_REQUEST]: (_m, ctx) => ctx.postUpdate(ctx.getText()),
  [WebviewToHost.CREATE_FILE]: async (m, ctx) => {
    await ctx.createFile(m.kind, m.name);
  },
  [WebviewToHost.RENDER_DIAGRAM]: async (m, ctx) => {
    await ctx.renderDiagram(m.id, m.lang, m.source);
  },
  [WebviewToHost.SHEET_REQUEST]: async (m, ctx) => {
    await ctx.sheetData(m.path);
  },
  [WebviewToHost.SHEET_WRITE]: async (m, ctx) => {
    await ctx.writeSheet(m.path, m.sheets);
  },
  [WebviewToHost.STATS]: (m, ctx) => ctx.stats(m.words, m.readingMinutes),
  [WebviewToHost.PREVIEW_REQUEST]: async (m, ctx) => {
    await ctx.previewLink(m.target);
  },
  [WebviewToHost.OPEN_AS_TEXT]: async (m, ctx) => {
    await ctx.openAsText(m.target);
  },
  [WebviewToHost.RUN_COMMAND]: async (m, ctx) => {
    await ctx.runCommand(m.command);
  },
  [WebviewToHost.IMAGE_UPLOAD]: async (m, ctx) => {
    await ctx.saveImage(m.name, m.base64);
  },
  [WebviewToHost.OPEN_LINK]: async (m, ctx) => {
    await ctx.openLink(m.target);
  },
  [WebviewToHost.EXPORT_PAYLOAD]: async (m, ctx) => {
    await ctx.exportDocument(m.format, m.doc, m.diagrams);
  },
};

/** Logic-free dispatch: one handler per message type. */
export function route(msg: ToHost, ctx: HostContext): void | Promise<void> {
  return (handlers[msg.type] as Handler)(msg, ctx);
}
