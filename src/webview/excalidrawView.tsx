import * as React from 'react';
import { createRoot, Root } from 'react-dom/client';
import { Excalidraw, exportToSvg } from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import { embedScene, extractScene } from '../core/editors/excalidrawSvg';

let root: Root | null = null;
// Plain defaults: Helvetica text and crisp (not hand-drawn) lines. The hand-drawn font can't load in note previews.
const DEFAULTS = { currentItemFontFamily: 2, currentItemRoughness: 0 };

/** Mounts Excalidraw for `.excalidraw` (json) or `.excalidraw.svg` (svg with the scene embedded). */
export function mountExcalidraw(el: HTMLElement, fileName: string, text: string, save: (text: string) => void): void {
  const isSvg = fileName.toLowerCase().endsWith('.svg');
  let initial: any = null;
  try {
    initial = isSvg ? extractScene(text) : text.trim() ? JSON.parse(text) : null;
  } catch {
    el.textContent = 'This file is not a valid Excalidraw scene.';
    return;
  }
  let timer: ReturnType<typeof setTimeout> | undefined;
  const onChange = (elements: readonly any[], appState: any, files: any) => {
    clearTimeout(timer);
    timer = setTimeout(async () => {
      const scene = { type: 'excalidraw', version: 2, source: 'flow-editor', elements, appState: { viewBackgroundColor: appState.viewBackgroundColor }, files };
      if (!isSvg) return save(JSON.stringify(scene, null, 2));
      const svg = await exportToSvg({ elements, appState: { ...appState, exportEmbedScene: false }, files });
      save(embedScene(svg.outerHTML, scene));
    }, 500);
  };
  root?.unmount();
  el.style.height = '100vh';
  root = createRoot(el);
  root.render(<Excalidraw initialData={initial ? { elements: initial.elements, appState: { ...DEFAULTS, ...initial.appState }, files: initial.files } : { appState: DEFAULTS }} onChange={onChange} />);
}
