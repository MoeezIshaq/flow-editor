/** Contract for the lightweight file editors (sheet, html outline, diagram viewers, bpmn). */
export type PanelKind = 'sheet' | 'htmlOutline' | 'diagram' | 'bpmn' | 'excalidraw';

export type PanelToHost = { type: 'PANEL_READY' } | { type: 'PANEL_CHANGE'; text: string };

export type PanelToWebview =
  | { type: 'PANEL_LOAD'; kind: PanelKind; fileName: string; text: string; rendered?: { ok: true; output: string } | { ok: false; error: string } };
