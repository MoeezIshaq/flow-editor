/** Contract for the lightweight file editors (sheet, html outline, diagram viewers, bpmn). */
export type PanelKind = 'sheet' | 'htmlOutline' | 'diagram' | 'bpmn' | 'excalidraw' | 'graph' | 'presentation' | 'vega' | 'pdf' | 'xlsx' | 'ofk' | 'file';

export type PanelToHost = { type: 'PANEL_READY' } | { type: 'PANEL_CHANGE'; text: string } | { type: 'PANEL_OPEN'; path: string } | { type: 'PANEL_ACTION'; action: 'openExternal' | 'saveCopy' | 'reveal' | 'openText' };

export type PanelToWebview =
  | { type: 'PANEL_LOAD'; kind: PanelKind; fileName: string; text: string; slides?: string[]; data?: string; workerUri?: string; file?: { kind: import('../core/files/kind').FileKind; name: string; size: number; modified: number; tooBig?: boolean }; preRenderPages?: number; present?: { fontSize: number; widthPct: number }; rendered?: { ok: true; output: string } | { ok: false; error: string } };
