# Excalidraw in Flowmark

This note shows an Excalidraw diagram embedded in Markdown. The drawing is a normal image file, so the note still works in any Markdown viewer.

![Request flow](architecture.excalidraw.svg)

**Double-click the diagram** to open it in the Excalidraw editor. Changes are saved back into `architecture.excalidraw.svg` and the preview here updates.

## Add your own

1. Use **Insert → Drawing** to create a new drawing next to this note.
2. Name it, then double-click the preview to start drawing.
3. Or drop any `*.excalidraw.svg` file in the folder and link it with `![alt](file.excalidraw.svg)`.

## Notes

- The scene is stored inside the SVG, so nothing else is needed to keep it editable.
- Because it is an SVG, it also exports cleanly to HTML, PDF and DOCX.
