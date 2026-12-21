/* Builds the list of words Wordle accepts as guesses (src/data/murliWords.js) from past murlis
   saved by scripts/fetch-murlis.mjs (.data/murlis/en and .data/murlis/hi).

   - English: every 5-letter word in the English murlis.
   - Hinglish: every word in the Hindi murlis, written in Roman letters the ways people usually
     type it (प्यार -> PYAAR or PYAR, देवता -> DEVTA, शान्ति -> SHANTI), keeping the 5-letter ones.
   It also reports any Wordle or crossword answer that does not appear in the murlis.

   node scripts/build-murli-words.mjs */
import fs from 'node:fs';
import path from 'node:path';
import { CROSSWORD_LEVELS, GAME_WORDS, WORDLE_BANK, WORDLE_REPLACED } from '../src/data/murliGames.js';
import { romanForms } from './roman.mjs';

const read = (lang) => {
  const dir = path.join('.data', 'murlis', lang);
  return fs.existsSync(dir) ? fs.readdirSync(dir).map((f) => fs.readFileSync(path.join(dir, f), 'utf8')) : [];
};

// word -> number of murlis it appears in
function count(texts, wordsOf) {
  const n = new Map();
  for (const t of texts) for (const w of new Set(wordsOf(t))) n.set(w, (n.get(w) || 0) + 1);
  return n;
}

const en = read('en');
const hi = read('hi');
if (!en.length || !hi.length) {
  console.error('No murlis saved yet: run node scripts/fetch-murlis.mjs first.');
  process.exit(1);
}

const enWords = count(en, (t) => (t.match(/[A-Za-z]+/g) || []).map((w) => w.toUpperCase()));
// a colon inside a word is how the murlis write ः (दु:ख)
const hiWords = count(hi, (t) => (t.match(/[\u0900-\u097F]+(?::[\u0900-\u097F]+)*/g) || []).flatMap(romanForms));

const five = (m) => [...m.keys()].filter((w) => /^[A-Z]{5}$/.test(w));
const list = [...new Set([...five(enWords), ...five(hiWords)])].sort();

// every answer must itself be a murli word, and every answer must be accepted as a guess
const answers = new Set([...Object.keys(GAME_WORDS), ...WORDLE_BANK.en.map((e) => e[0]), ...WORDLE_BANK.hg.map((e) => e[0])]);
CROSSWORD_LEVELS.forEach((l) => l.words.forEach(([w]) => answers.add(w)));
// words replaced from a date on (WORDLE_REPLACED) stay only for the days already played
const retired = new Set(['en', 'hg'].flatMap((m) => Object.keys(WORDLE_REPLACED[m] || {})));
const missing = [...answers].filter((w) => !retired.has(w) && !enWords.has(w) && !hiWords.has(w)).sort();

const out = `/* Words Wordle accepts as a guess: every 5-letter word found in ${en.length} English and ${hi.length}
   Hindi murlis (Hindi words in Roman letters, the usual spellings). Made by scripts/build-murli-words.mjs;
   don't edit by hand. */
export const MURLI_WORDS = new Set(${JSON.stringify(list.join(' '))}.split(' '));
`;
fs.writeFileSync('src/data/murliWords.js', out);
// every word of any length with how many murlis have it, for checking the games' answers (not shipped)
fs.writeFileSync(path.join('.data', 'murli-words-all.json'), JSON.stringify({ en: Object.fromEntries(enWords), hi: Object.fromEntries(hiWords) }));

console.log(`murlis: ${en.length} English, ${hi.length} Hindi`);
console.log(`5-letter words: ${five(enWords).length} English, ${five(hiWords).length} Hinglish forms, ${list.length} in all`);
console.log(`src/data/murliWords.js: ${(out.length / 1024).toFixed(0)} KB`);
console.log(missing.length ? `answers NOT found in the murlis: ${missing.join(', ')}` : 'every answer word is found in the murlis');
