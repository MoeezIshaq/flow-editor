import { embedScene } from './excalidrawSvg';
import { Sheets, writeWorkbook } from './xlsx';

/** Files the Insert menu can create next to the note. */
export const NEW_FILE_KINDS = ['drawing', 'bpmn', 'openflow', 'spreadsheet'] as const;
export type NewFileKind = (typeof NEW_FILE_KINDS)[number];

export const EMPTY_BPMN = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" id="Definitions_1" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Process_1" isExecutable="false" />
  <bpmndi:BPMNDiagram id="BPMNDiagram_1"><bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="Process_1" /></bpmndi:BPMNDiagram>
</bpmn:definitions>
`;

export const OFK_STARTER = '%% ofk 1\narchitecture right\nClient [tech/react]\nAPI [aws/lambda]\nStore [gcp/pubsub]\nClient -> API : request\nAPI -> Store : publish\n';
export const D2_STARTER = 'client -> api: request\napi -> database: query\n';
export const DOT_STARTER = 'digraph G {\n  rankdir=LR;\n  client -> api -> database;\n}\n';
export const STARTER_SHEETS: Sheets = [{ name: 'Sheet1', rows: [['Column A', 'Column B', 'Column C'], ['', '', ''], ['', '', '']] }];

const EMPTY_SCENE = { type: 'excalidraw', version: 2, source: 'flow-editor', elements: [], appState: { viewBackgroundColor: '#ffffff' }, files: {} };
const emptyDrawingSvg = () =>
  embedScene('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360" viewBox="0 0 640 360"><rect width="640" height="360" fill="#ffffff"/></svg>', EMPTY_SCENE);

const BASE: Record<NewFileKind, string> = { drawing: 'drawing.excalidraw.svg', bpmn: 'diagram.bpmn', openflow: 'canvas.ofk', spreadsheet: 'spreadsheet.xlsx' };

/** `diagram.bpmn`, or `diagram-1.bpmn`, `diagram-2.bpmn`... so an existing file is never overwritten. */
function unique(name: string, taken: Set<string>): string {
  if (!taken.has(name)) return name;
  const dot = name.indexOf('.');
  const stem = name.slice(0, dot), ext = name.slice(dot);
  for (let i = 1; ; i++) if (!taken.has(`${stem}-${i}${ext}`)) return `${stem}-${i}${ext}`;
}

export const DEFAULT_NAMES = BASE;

/** Keeps only a bare file name with the kind's extension; empty or unusable input falls back to the default. */
export function cleanName(kind: NewFileKind, raw?: string): string {
  const def = BASE[kind];
  const ext = def.slice(def.indexOf('.'));
  let n = (raw ?? '').trim().split(/[\\/]/).pop()!.replace(/^\.+/, '');
  if (!n) return def;
  if (!n.toLowerCase().endsWith(ext)) n = n.replace(/\.[^.]*$/, '') + ext;
  return n === ext ? def : n;
}

export async function newFile(kind: NewFileKind, taken: Set<string>, name?: string): Promise<{ fileName: string; bytes: Uint8Array }> {
  const fileName = unique(cleanName(kind, name), taken);
  const text = (s: string) => new TextEncoder().encode(s);
  switch (kind) {
    case 'drawing': return { fileName, bytes: text(emptyDrawingSvg()) };
    case 'bpmn': return { fileName, bytes: text(EMPTY_BPMN) };
    case 'openflow': return { fileName, bytes: text(OFK_STARTER) };
    case 'spreadsheet': return { fileName, bytes: await writeWorkbook(STARTER_SHEETS) };
  }
}
