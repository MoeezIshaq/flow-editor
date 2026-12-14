/** Contract for the lightweight file editors (sheet, html outline, diagram viewers, bpmn). */
export type PanelKind = 'sheet' | 'htmlOutline' | 'diagram' | 'bpmn' | 'excalidraw' | 'graph' | 'presentation' | 'vega' | 'pdf' | 'xlsx' | 'ofk';

export type PanelToHost = { type: 'PANEL_READY' } | { type: 'PANEL_CHANGE'; text: string } | { type: 'PANEL_OPEN'; path: string };

export type PanelToWebview =
  | { type: 'PANEL_LOAD'; kind: PanelKind; fileName: string; text: string; slides?: string[]; data?: string; workerUri?: string; preRenderPages?: number; present?: { fontSize: number; widthPct: number }; rendered?: { ok: true; output: string } | { ok: false; error: string } };
