# Flow Editor

A WYSIWYG Markdown workspace for VS Code. Files stay plain GitHub-Flavored Markdown on disk; the rich view is only a view.

## Run it
```
npm install
npm run build
```
Press **F5** in VS Code (uses `.vscode/launch.json`). Open any `.md` file; it opens in Flow Editor by default.

## Package
`npx @vscode/vsce package` (needs a `repository` field or `--allow-missing-repository`).

## What is in it
- **Editor**: toolbar, slash menu (`/`), block actions, emoji, copy/paste as Markdown, image paste/drop with resize handles, find & replace (Cmd/Ctrl+F), link bar (Cmd/Ctrl+K), outline, word count, source toggle, tables with sort, CSV/TSV paste-as-table, spell check, mermaid diagrams.
- **Save fidelity**: unedited blocks are written back byte-for-byte; one edit changes only that block; CRLF is kept.
- **Extended syntax**: alerts, `<mark>`, `++underline++`, text colour, panels, wikilinks (with autocomplete on `[[`), embeds, hashtags, file cards, review comments `%%x%%`, ```` ```toc ````, frontmatter. A linter reports near-misses in the Problems panel.
- **Export**: HTML, PDF (needs Chrome/Chromium; `flowEditor.chromePath`), DOCX.
- **Other editors**: BPMN, Excalidraw (`.excalidraw`, `.excalidraw.svg`), D2/Graphviz viewer (needs `d2`/`dot`), Vega-Lite (`.vl.json` and ```` ```vega-lite ````), PDF viewer (pdf.js), xlsx editor (values only; formatting and formulas are not preserved on save), CSV/TSV grid and HTML outline (via *Open With*).
- **Agent tooling**: an MCP server (`dist/mcp-server.js`, stdio, no model calls) exposing the vault: find/get docs, related notes, issues, review comments, validate, syntax, update frontmatter, create note. Run *Flow: Register MCP Server* to write `.vscode/mcp.json`. The index is persisted as `graph.json`/`search.json` under the Flow home (`~/Library/Application Support/flow-editor` on macOS).
- **Vault**: background index, backlinks, search, broken-link report, orphan detection, 3D graph, Link Guardian (fixes links on rename/move).
- **Presentation** (Cmd/Ctrl+Shift+Alt+P), **Save to Git** (Cmd/Ctrl+Alt+G), **Convert to Markdown** (needs `markitdown`).
- Themes (8 families, light/dark), zoom and width settings under `flowEditor.*`.

## Not included
AI features of any kind, Jira/Confluence, marketplace/skills, OpenFlowKit, collaboration, semantic search, and the engineering harness. Smaller gaps: a block drag handle (use the block buttons), CodeMirror source mode (plain textarea), Excalidraw mermaid conversion and bundled fonts.

## Develop
`npm test` (jest, jsdom), `npm run typecheck`, `npm run generate:settings` after editing `src/shared/settingsRegistry.ts`.
The central seam is the round trip `openDocument(markdown) -> serialize()`; add a failing fixture there before any syntax change.
