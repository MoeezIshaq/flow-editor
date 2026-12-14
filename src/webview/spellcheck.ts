import { Extension } from '@tiptap/core';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { Decoration, DecorationSet } from '@tiptap/pm/view';
import NSpell from 'nspell';
// @ts-expect-error raw text imports handled by esbuild's text loader
import aff from '../../node_modules/dictionary-en/index.aff';
// @ts-expect-error raw text imports handled by esbuild's text loader
import dic from '../../node_modules/dictionary-en/index.dic';
import { misspellings } from '../core/spell';

const speller = NSpell(aff as string, dic as string);
const SKIP_NODES = new Set(['codeBlock', 'frontmatter', 'rawInlineHtml', 'wikilink', 'embedChip', 'hashtag']);
const key = new PluginKey('flowSpell');

export const userDictionary = new Set<string>();

/** Red wavy underline for misspelled words; skips code and frontmatter. */
export const SpellCheck = Extension.create({
  name: 'spellCheck',
  addProseMirrorPlugins() {
    const build = (doc: any) => {
      const decos: Decoration[] = [];
      doc.descendants((node: any, pos: number, parent: any) => {
        if (SKIP_NODES.has(node.type.name) || node.marks?.some((m: any) => m.type.name === 'code')) return false;
        if (!node.isText || (parent && SKIP_NODES.has(parent.type.name))) return true;
        for (const m of misspellings(node.text, (w) => speller.correct(w), userDictionary)) {
          decos.push(Decoration.inline(pos + m.from, pos + m.to, { class: 'misspelled', spellcheck: 'false' }));
        }
        return true;
      });
      return DecorationSet.create(doc, decos);
    };
    return [
      new Plugin({
        key,
        state: { init: (_, s) => build(s.doc), apply: (tr, old) => (tr.docChanged ? build(tr.doc) : old) },
        props: { decorations: (s) => key.getState(s) },
      }),
    ];
  },
});

export const spellSuggest = (word: string): string[] => speller.suggest(word);
export const ignoreWord = (word: string): void => void userDictionary.add(word.toLowerCase());
