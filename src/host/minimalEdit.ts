export interface Edit {
  start: number;
  end: number;
  text: string;
}

const isLowSurrogate = (c: number) => c >= 0xdc00 && c <= 0xdfff;

/** One ranged replace turning `oldText` into `newText`; null when equal. Never splits \r\n or surrogate pairs. */
export function minimalEdit(oldText: string, newText: string): Edit | null {
  if (oldText === newText) return null;
  const max = Math.min(oldText.length, newText.length);
  let start = 0;
  while (start < max && oldText[start] === newText[start]) start++;
  while (start > 0 && (isLowSurrogate(oldText.charCodeAt(start)) || (oldText[start - 1] === '\r' && oldText[start] === '\n'))) start--;

  let endOld = oldText.length;
  let endNew = newText.length;
  while (endOld > start && endNew > start && oldText[endOld - 1] === newText[endNew - 1]) {
    endOld--;
    endNew--;
  }
  while (
    endOld < oldText.length &&
    (isLowSurrogate(oldText.charCodeAt(endOld)) || (oldText[endOld - 1] === '\r' && oldText[endOld] === '\n'))
  ) {
    endOld++;
    endNew++;
  }
  return { start, end: endOld, text: newText.slice(start, endNew) };
}

export function applyEdit(text: string, e: Edit): string {
  return text.slice(0, e.start) + e.text + text.slice(e.end);
}
