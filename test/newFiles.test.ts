/** @jest-environment node */
import { newFile, NEW_FILE_KINDS } from '../src/core/editors/templates';
import { ofkToMermaid } from '../src/core/editors/ofk';
import { readWorkbook } from '../src/core/editors/xlsx';
import { extractScene } from '../src/core/editors/excalidrawSvg';

describe('new files created by the Insert menu', () => {
  it('creates a drawing as an excalidraw.svg that renders and carries an editable empty scene', async () => {
    const f = await newFile('drawing', new Set());
    expect(f.fileName).toBe('drawing.excalidraw.svg');
    const svg = Buffer.from(f.bytes).toString('utf8');
    expect(svg).toContain('<svg');
    expect(extractScene(svg)).toMatchObject({ type: 'excalidraw', elements: [] });
  });
  it('creates a BPMN file with a valid empty diagram', async () => {
    const f = await newFile('bpmn', new Set());
    expect(f.fileName).toBe('diagram.bpmn');
    expect(Buffer.from(f.bytes).toString('utf8')).toContain('<bpmn:definitions');
  });
  it('creates an OpenFlow canvas as a .ofk text file', async () => {
    const f = await newFile('openflow', new Set());
    expect(f.fileName).toBe('canvas.ofk');
    expect(Buffer.from(f.bytes).toString('utf8')).toMatch(/^%% ofk 1/);
  });
  it('creates a real xlsx workbook with a starter sheet', async () => {
    const f = await newFile('spreadsheet', new Set());
    expect(f.fileName).toBe('spreadsheet.xlsx');
    const sheets = await readWorkbook(f.bytes);
    expect(sheets[0].name).toBe('Sheet1');
    expect(sheets[0].rows.flat().filter(Boolean)).toEqual([]); // a blank sheet, no placeholder data
  });
  it('never reuses an existing name', async () => {
    expect((await newFile('bpmn', new Set(['diagram.bpmn']))).fileName).toBe('diagram-1.bpmn');
    expect((await newFile('drawing', new Set(['drawing.excalidraw.svg', 'drawing-1.excalidraw.svg']))).fileName).toBe('drawing-2.excalidraw.svg');
  });
  it('lists every kind', () => { expect([...NEW_FILE_KINDS].sort()).toEqual(['bpmn', 'drawing', 'openflow', 'spreadsheet']); });
});

describe('OpenFlow (OFK) to Mermaid, so OFK diagrams render', () => {
  it('converts nodes, edges with labels, and direction', () => {
    const out = ofkToMermaid('%% ofk 1\narchitecture right\nClient [tech/react]\nAPI [aws/lambda]\nClient -> API : request\n');
    expect(out).toContain('flowchart LR');
    expect(out).toContain('Client["Client"]');
    expect(out).toContain('API["API"]');
    expect(out).toContain('Client -->|request| API');
  });
  it('turns groups into subgraphs', () => {
    const out = ofkToMermaid('architecture down\ngroup Backend [aws/cloud] {\n  API [aws/lambda]\n  DB [aws/rds]\n}\nAPI -> DB\n');
    expect(out).toContain('flowchart TD');
    expect(out).toContain('subgraph Backend["Backend"]');
    expect(out).toContain('end');
    expect(out).toContain('API -->DB'.replace('-->DB', '--> DB'));
  });
  it('creates nodes that appear only in edges and makes safe ids', () => {
    const out = ofkToMermaid('Web App -> API Server : calls\n');
    expect(out).toContain('Web_App["Web App"]');
    expect(out).toContain('API_Server["API Server"]');
    expect(out).toContain('Web_App -->|calls| API_Server');
  });
  it('ignores the header, kind and view lines and comments', () => {
    const out = ofkToMermaid('%% ofk 1\n# note\narchitecture right\nofk view="Main"\nA -> B\n');
    expect(out).not.toMatch(/ofk|architecture|note/);
  });
  it('does not execute or pass through mermaid directives', () => {
    const out = ofkToMermaid('A -> B : x"]; click A call alert()\n');
    expect(out).not.toMatch(/(^|\n)\s*click /); // no injected directive line
    expect(out).not.toContain(';');
    expect(out.split('\n').length).toBe(4); // header, two nodes, one edge
  });
});

import { cleanName } from '../src/core/editors/templates';
describe('cleanName', () => {
  it('adds the extension, strips paths and falls back to the default', () => {
    expect(cleanName('spreadsheet', 'budget')).toBe('budget.xlsx');
    expect(cleanName('spreadsheet', '../../etc/budget.xlsx')).toBe('budget.xlsx');
    expect(cleanName('spreadsheet', '  ')).toBe('spreadsheet.xlsx');
    expect(cleanName('drawing', 'sketch')).toBe('sketch.excalidraw.svg');
    expect(cleanName('bpmn', 'flow.xml')).toBe('flow.bpmn');
  });
});
