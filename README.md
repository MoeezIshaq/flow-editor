<p align="center"><img src="media/icon.png" width="96" alt="Flowmark logo"></p>

# Flowmark: WYSIWYG Markdown Editor for VS Code

Write Markdown the way it will look. Flowmark opens `.md` files in a rich editor with a toolbar, tables, Excel-style spreadsheets, Excalidraw and Mermaid diagrams and linked notes. It also opens PDFs, Word files, images, archives and more in native-style viewers. The file on disk stays **plain GitHub-Flavored Markdown**. Nothing is locked in, and unedited parts of your file are saved back byte-for-byte.

![Flowmark editing a note with a spreadsheet and a diagram](media/screenshots/editor-light.png)

## Highlights

- **Visual editing**: toolbar, slash menu (`/`), block handle (add or drag blocks), tables with sort, task lists, callouts, emoji, images by paste or drop, find and replace, outline and word count.
- **Spreadsheets in your notes**: Insert → Spreadsheet creates an `.xlsx` next to the note and embeds an Excel-style grid (formula bar, formatting toolbar, sheet tabs) you edit in place.
- **Diagrams**: Mermaid, D2, Graphviz, Vega-Lite, BPMN, OpenFlow canvases and **Excalidraw**. Insert → Drawing puts a live preview in the note; double-click it to edit in the full Excalidraw editor.
- **Open almost any file**: a native-style PDF reader (thumbnails, outline, page navigation, zoom, fit, rotate, find, document properties, save a copy), plus viewers for Word `.docx`, images, audio and video, zip archives, text and code, and a hex view for anything else. Right-click a file → *Open With…* → *Flowmark File Viewer* for any file type.
- **Linked notes**: `[[wikilinks]]` with autocomplete, backlinks, link previews on hover, a graph view, and Link Guardian, which repairs links when you rename or move files.
- **Dark and light**: 8 theme families, switchable from the app menu.
- **Export**: HTML, PDF (needs Chrome or Chromium) and DOCX.
- **Plain files, safe saves**: one edit changes only that block; CRLF and front matter are preserved.
- **Private by design**: no accounts, no telemetry, no AI services. Everything runs locally. Your notes and files never leave your machine.

![PDF viewer with thumbnails and search](media/screenshots/pdf-viewer.png)

![Excalidraw drawings inside a note](media/screenshots/excalidraw-in-note.png)

![Excalidraw editor](media/screenshots/excalidraw-editor.png)

![Word documents open in place](media/screenshots/word-viewer.png)

![Archive contents](media/screenshots/archive-viewer.png)

![Dark theme](media/screenshots/editor-dark.png)

![Insert menu](media/screenshots/insert-menu.png)

## Getting started

1. Install the extension and open any `.md` file. It opens in Flowmark by default; use **Open as text** in the toolbar or *Open With…* to switch.
2. Type `/` for blocks, or use the **Insert** menu.
3. Open the **Flow** icon in the activity bar for your notes, graph and search.

## Requirements and limits

- PDF export needs Chrome or Chromium (`flowEditor.chromePath`). D2 and Graphviz diagrams need the `d2` and `dot` commands on your PATH.
- Spreadsheets keep cell values and basic formatting. Formulas, charts and images inside an existing `.xlsx` are not preserved when saved.
- Spreadsheet formulas are not calculated.

## Settings

All settings live under `flowEditor.*` (theme, zoom, content width, media folder and more). Open them from the app menu → **Settings**.

## Other tools

An MCP server (`dist/mcp-server.js`, stdio, no model calls) exposes your notes to tools that speak MCP. Run **Flow: Register MCP Server** to write `.vscode/mcp.json`.

## License

MIT

## Develop
`npm test` (jest, jsdom), `npm run typecheck`, `npm run generate:settings` after editing `src/shared/settingsRegistry.ts`.
The central seam is the round trip `openDocument(markdown) -> serialize()`; add a failing fixture there before any syntax change.
