export interface Misspelling { word: string; from: number; to: number }

const SKIP = /https?:\/\/\S+|[\w.+-]+@[\w-]+\.[\w.-]+|www\.\S+/g;

/** Finds misspelled words in plain prose. Ignores camelCase, digits, ALL-CAPS, single letters, URLs and emails. */
export function misspellings(text: string, isCorrect: (word: string) => boolean, userDict: Set<string> = new Set()): Misspelling[] {
  const masked = text.replace(SKIP, (m) => ' '.repeat(m.length));
  const out: Misspelling[] = [];
  for (const m of masked.matchAll(/[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*/g)) {
    const word = m[0];
    if (word.length < 2 || /\d/.test(word)) continue;
    if (word === word.toUpperCase()) continue;
    if (/[a-z][A-Z]/.test(word)) continue; // camelCase
    if (userDict.has(word.toLowerCase()) || isCorrect(word) || isCorrect(word.toLowerCase())) continue;
    out.push({ word, from: m.index!, to: m.index! + word.length });
  }
  return out;
}
