if (typeof globalThis.structuredClone === 'undefined') globalThis.structuredClone = (v) => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

// jsdom has no layout engine: give ProseMirror's scroll/coordinate code harmless empty answers.
const emptyRects = () => { const l = []; l.item = () => null; return l; };
const zeroRect = () => ({ top: 0, left: 0, bottom: 0, right: 0, width: 0, height: 0, x: 0, y: 0 });
if (typeof Range !== 'undefined') {
  Range.prototype.getClientRects ??= emptyRects;
  Range.prototype.getBoundingClientRect ??= zeroRect;
}
if (typeof Text !== 'undefined') Text.prototype.getClientRects ??= emptyRects;
if (typeof Element !== 'undefined') Element.prototype.scrollIntoView ??= () => {};
