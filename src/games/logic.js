/* Murli Games: rules shared by the screens, the Firestore repo and the tests.
   Pure functions only (no React, no Firestore), so `node scripts/test-games.mjs` can run them.
   Spec: Murli-Games-DB-Spec v1.0 (12 Dec 2026). Section numbers below refer to it. */
import { CROSSWORD_LEVELS, GAME_WORDS, WORDLE_BANK, WORDLE_REPLACED, WORDLE_START } from '../data/murliGames.js';

export const WORD_LEN = 5;
export const MAX_TRIES = 6;
export const MODES = ['en', 'hg'];
export const MODE_NAMES = { en: 'English', hg: 'Hinglish' };
const IST_MS = 330 * 60 * 1000; // UTC+05:30
const DAY_MS = 864e5;

/* ---------- dates (India time, section 4) ---------- */

/** Today's India date as "YYYY-MM-DD". `now` (ms) is for tests. */
export const istToday = (now = Date.now()) => new Date(now + IST_MS).toISOString().slice(0, 10);

/** Day number since 1970-01-01 for a "YYYY-MM-DD" key. */
export function dayIdx(key) {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / DAY_MS);
}
export const idxKey = (i) => new Date(i * DAY_MS).toISOString().slice(0, 10);
export const shiftKey = (key, n) => idxKey(dayIdx(key) + n);

/** Wordle day number: 12 Dec 2026 is day 1. */
export const wordleDayNumber = (key) => dayIdx(key) - dayIdx(WORDLE_START) + 1;

/** Time left until the next India midnight, as "hh:mm:ss". */
export function untilNextDay(now = Date.now()) {
  const t = now + IST_MS;
  const s = Math.max(0, Math.floor((Math.floor(t / DAY_MS + 1) * DAY_MS - t) / 1000));
  const p = (x) => (x < 10 ? '0' : '') + x;
  return `${p(Math.floor(s / 3600))}:${p(Math.floor(s / 60) % 60)}:${p(s % 60)}`;
}

/* ---------- words ---------- */

/** Capital letters A-Z only (section 4). */
export const cleanLetters = (s) => String(s || '').toUpperCase().replace(/[^A-Z]/g, '');
export const isGuess = (g) => typeof g === 'string' && /^[A-Z]{5}$/.test(g);

/**
 * True when a guess is a real murli word: in `murliWords` (src/data/murliWords.js, built from past
 * murlis), or one of the games' own words. Without the list (not loaded yet), any 5 letters pass,
 * so the game never gets stuck.
 */
export const isMurliGuess = (g, murliWords) => isGuess(g) && (!murliWords || murliWords.has(g) || !!GAME_WORDS[g]);

/**
 * Up to `n` murli words to suggest after a guess that is not a murli word: 5-letter game words of
 * the mode's spelling (English or Hinglish), never the answer, the ones sharing most letters with
 * the guess first.
 */
export function murliSuggestions(guess, mode, answer, n = 3, rand = Math.random) {
  const tag = mode === 'hg' ? 'h' : 'e';
  const letters = new Set(String(guess || ''));
  const shared = (w) => [...new Set(w)].filter((ch) => letters.has(ch)).length;
  return Object.keys(GAME_WORDS)
    .filter((w) => isGuess(w) && w !== answer && GAME_WORDS[w][0] === tag)
    .map((w) => [w, shared(w) + rand()])
    .sort((x, y) => y[1] - x[1])
    .slice(0, n)
    .map(([w]) => w);
}

/** Clue for a word in 'e' (English) or 'h' (Hinglish). */
export function clueOf(word, lang) {
  const v = GAME_WORDS[word];
  return v ? (lang === 'h' ? v[2] : v[1]) : '';
}
/** "Eng" or "Hing": the language of the answer word, shown beside crossword clues. */
export const tagOf = (word) => (GAME_WORDS[word] && GAME_WORDS[word][0] === 'e' ? 'Eng' : 'Hing');

/**
 * The Wordle bank of a mode on an India date (default: from now on), keeping only valid 5-letter
 * words that have clues. Words in WORDLE_REPLACED take their new word from its date on; each keeps
 * its place, so every other day's word stays the same.
 */
export function bankOf(mode, date = '9999-12-31') {
  const swap = date >= WORDLE_REPLACED.from ? WORDLE_REPLACED[mode] || {} : {};
  return (WORDLE_BANK[mode] || []).map((e) => swap[e[0]] || e).filter(([w]) => isGuess(w) && GAME_WORDS[w]);
}

/* ---------- Wordle ---------- */

/**
 * Colour result of one guess: 'c' green, 'p' yellow, 'a' grey (section 6.2).
 * Pass 1 marks exact matches; pass 2 gives yellow only while the word still has an unused copy.
 */
export function evaluate(guess, target) {
  const n = target.length;
  const res = Array(n).fill('a');
  const used = Array(n).fill(false);
  for (let i = 0; i < n; i++) if (guess[i] === target[i]) { res[i] = 'c'; used[i] = true; }
  for (let i = 0; i < n; i++) {
    if (res[i] === 'c') continue;
    for (let j = 0; j < n; j++) {
      if (!used[j] && target[j] === guess[i]) { res[i] = 'p'; used[j] = true; break; }
    }
  }
  return res.join('');
}

function mulberry(a) {
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Seeded shuffle of 0..n-1 (the same on every phone). */
export function perm(n, seed) {
  const a = Array.from({ length: n }, (_, i) => i);
  const r = mulberry(seed);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
const SEED = { en: 2202, hg: 3303 };

/** Shuffled bank order for round r of a mode; a round never starts with the word that ended the last one. */
function roundOrder(mode, n, r) {
  const p = perm(n, SEED[mode] + r * 7919);
  if (r > 0 && n > 1) {
    const prev = perm(n, SEED[mode] + (r - 1) * 7919);
    if (p[0] === prev[n - 1]) [p[0], p[1]] = [p[1], p[0]];
  }
  return p;
}

/**
 * Word of the day for a mode and India date: [word, murli line] (section 6.2).
 * Day 1 is WORDLE_START; the bank is shuffled once per round and used day by day,
 * so everyone gets the same word. Round 1 matches the prototype exactly.
 */
export function dailyEntry(mode, key) {
  const bank = bankOf(mode, key);
  const n = bank.length;
  const i = dayIdx(key) - dayIdx(WORDLE_START);
  const r = Math.floor(i / n);
  const k = ((i % n) + n) % n;
  return bank[roundOrder(mode, n, r)[k]];
}

/** A random practice word, different from `prev` when possible. Practice is never saved. */
export function practiceEntry(mode, prev, rand = Math.random) {
  const bank = bankOf(mode);
  let pick;
  do pick = bank[Math.floor(rand() * bank.length)];
  while (bank.length > 1 && pick[0] === prev);
  return pick;
}

/** Status after a list of guesses: in_progress, won or lost. */
export function wordleStatus(guesses, word) {
  if (guesses.includes(word)) return 'won';
  return guesses.length >= MAX_TRIES ? 'lost' : 'in_progress';
}

/** Best colour of each letter on the keyboard (green beats yellow beats grey). */
export function keyColours(guesses, word) {
  const rank = { a: 1, p: 2, c: 3 };
  const best = {};
  guesses.forEach((g) => {
    const st = evaluate(g, word);
    [...g].forEach((ch, i) => {
      if (!best[ch] || rank[st[i]] > rank[best[ch]]) best[ch] = st[i];
    });
  });
  return best;
}

/* ---------- streaks (section 6.4) ---------- */

/**
 * Streak numbers from a list of winning India dates.
 * current = run of consecutive days ending today or yesterday (0 otherwise); best = longest run.
 */
export function streakStats(days, today) {
  const set = new Set(days);
  const t = dayIdx(today);
  let cur = 0;
  let d = set.has(today) ? t : set.has(idxKey(t - 1)) ? t - 1 : null;
  while (d !== null && set.has(idxKey(d))) { cur++; d--; }
  let best = 0;
  let run = 0;
  let prev = null;
  [...set].map(dayIdx).sort((a, b) => a - b).forEach((x) => {
    run = prev !== null && x === prev + 1 ? run + 1 : 1;
    if (run > best) best = run;
    prev = x;
  });
  return { current: cur, best, doneToday: set.has(today) };
}

/** Winning days of Wordle: dates where either mode was won. `plays` = [{date, mode, status}]. */
export const wordleWinDays = (plays) => [...new Set(plays.filter((p) => p.status === 'won').map((p) => p.date))];

/** Winning days of the crossword: first-completion dates. `progress` = [{level, completedOn}]. */
export const crosswordDoneDays = (progress) => [...new Set(progress.filter((p) => p.completedOn).map((p) => p.completedOn))];

/** Last 14 India dates (oldest first) with whether each is in `days`. */
export function lastDays(days, today, n = 14) {
  const set = new Set(days);
  return Array.from({ length: n }, (_, i) => {
    const key = shiftKey(today, i - (n - 1));
    return { key, won: set.has(key), today: key === today };
  });
}

/** Played / won / average tries per mode (section 6.5). In-progress plays count nowhere. */
export function wordleModeStats(plays, mode) {
  const done = plays.filter((p) => p.mode === mode && p.status !== 'in_progress');
  const won = done.filter((p) => p.status === 'won');
  const avg = won.length ? (won.reduce((s, p) => s + p.guesses.length, 0) / won.length).toFixed(1) : '–';
  return { played: done.length, won: won.length, avg };
}

/* ---------- crossword (sections 2.2 and 6.3) ---------- */

export const LEVEL_COUNT = CROSSWORD_LEVELS.length;
/** Size and word count of each level, for the level list. */
export const CROSSWORD_SIZES = CROSSWORD_LEVELS.map((p) => ({ rows: p.rows, cols: p.cols, words: p.words.length }));

/**
 * Grid model of a level: cells[r][c] = null (block) or { sol, a, d, num },
 * where a/d are the indexes of the Across/Down word through the cell (-1 when none).
 * Numbers go row by row, left to right; an Across and a Down word starting together share one.
 */
export function cwModel(level) {
  const p = CROSSWORD_LEVELS[level - 1];
  const cells = Array.from({ length: p.rows }, () => Array(p.cols).fill(null));
  const words = p.words.map(([w, d, r, c], i) => ({ w, d, r, c, i, num: 0 }));
  words.forEach((x) => {
    for (let k = 0; k < x.w.length; k++) {
      const rr = x.r + (x.d === 'D' ? k : 0);
      const cc = x.c + (x.d === 'A' ? k : 0);
      if (!cells[rr][cc]) cells[rr][cc] = { sol: x.w[k], a: -1, d: -1, num: 0 };
      cells[rr][cc][x.d === 'A' ? 'a' : 'd'] = x.i;
    }
  });
  let n = 0;
  for (let r = 0; r < p.rows; r++) {
    for (let c = 0; c < p.cols; c++) {
      const starts = words.filter((w) => w.r === r && w.c === c);
      if (starts.length) {
        n++;
        cells[r][c].num = n;
        starts.forEach((w) => { w.num = n; });
      }
    }
  }
  // clue order: all Across by number, then all Down by number
  const order = words
    .map((w) => w.i)
    .sort((a, b) => (words[a].d !== words[b].d ? (words[a].d === 'A' ? -1 : 1) : words[a].num - words[b].num));
  return { level, rows: p.rows, cols: p.cols, cells, words, order };
}

/** Squares of a word as [row, col] pairs. */
export const wordCells = (w) =>
  Array.from({ length: w.w.length }, (_, k) => [w.r + (w.d === 'D' ? k : 0), w.c + (w.d === 'A' ? k : 0)]);

/** Grid text, row by row: '#' block, '_' empty, A-Z letter (section 5.2). */
export function emptyGrid(m) {
  let s = '';
  for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) s += m.cells[r][c] ? '_' : '#';
  return s;
}
export function solutionGrid(m) {
  let s = '';
  for (let r = 0; r < m.rows; r++) for (let c = 0; c < m.cols; c++) s += m.cells[r][c] ? m.cells[r][c].sol : '#';
  return s;
}

/** True when a saved grid has the right size and its blocks in the right places. */
export function gridFits(m, grid) {
  if (typeof grid !== 'string' || grid.length !== m.rows * m.cols) return false;
  const empty = emptyGrid(m);
  for (let i = 0; i < grid.length; i++) {
    if ((empty[i] === '#') !== (grid[i] === '#')) return false;
    if (grid[i] !== '#' && grid[i] !== '_' && !/[A-Z]/.test(grid[i])) return false;
  }
  return true;
}

/** Grid with one square set to a letter, or cleared with ''. Blocks never change. */
export function setCell(m, grid, r, c, letter) {
  const i = r * m.cols + c;
  if (!m.cells[r] || !m.cells[r][c]) return grid;
  const ch = letter ? cleanLetters(letter).slice(0, 1) : '_';
  if (!ch) return grid;
  return grid.slice(0, i) + ch + grid.slice(i + 1);
}

/** Squares holding a wrong letter, as [row, col]; empty squares are not listed (Check). */
export function wrongCells(m, grid) {
  const out = [];
  const sol = solutionGrid(m);
  for (let i = 0; i < grid.length; i++) {
    if (/[A-Z]/.test(grid[i]) && grid[i] !== sol[i]) out.push([Math.floor(i / m.cols), i % m.cols]);
  }
  return out;
}

export const isSolved = (m, grid) => grid === solutionGrid(m);

/**
 * Reveal letter: { grid, changed }. A square that already holds the right letter does not change
 * and must not be counted (section 6.3).
 */
export function revealCell(m, grid, r, c) {
  const cell = m.cells[r] && m.cells[r][c];
  if (!cell) return { grid, changed: false };
  const i = r * m.cols + c;
  if (grid[i] === cell.sol) return { grid, changed: false };
  return { grid: grid.slice(0, i) + cell.sol + grid.slice(i + 1), changed: true };
}

/** Level state for the level list: done, open (level 1 or previous done) or locked. */
export function levelState(level, doneSet) {
  if (doneSet.has(level)) return 'done';
  return level === 1 || doneSet.has(level - 1) ? 'open' : 'locked';
}

/* ---------- phone (section 4) ---------- */

/** "+91 98765 43210" -> "9876543210"; null when it is not a valid Indian mobile number. */
export function normalizePhone(input) {
  let p = String(input || '').replace(/\D/g, '');
  if (p.length > 10 && p.startsWith('91')) p = p.slice(p.length - 10);
  return /^[6-9]\d{9}$/.test(p) ? p : null;
}

/* ---------- joining two copies of a player's games (this phone + Firestore) ---------- */

const letters = (grid) => (grid.match(/[A-Z]/g) || []).length;

/**
 * Joins Firestore's copy into this phone's copy.
 * Wordle: Firestore's play wins when it has at least as many guesses (or is finished).
 * Crossword: a completed level wins (first completion date kept); otherwise the one with more letters.
 * Used by gamesRepo when the app opens.
 */
export function mergeGames(local, remote) {
  if (!remote) return local;
  const out = { ...local, wordle: { ...local.wordle }, cw: { ...local.cw }, dirty: { ...local.dirty } };
  remote.wordle.forEach((r) => {
    const id = `${r.date}_${r.mode}`;
    const l = out.wordle[id];
    const rp = { date: r.date, mode: r.mode, guesses: r.guesses || [], status: r.status };
    if (!l || rp.guesses.length >= l.guesses.length || (rp.status !== 'in_progress' && l.status === 'in_progress')) {
      out.wordle[id] = rp; // Firestore already has everything this phone has (or more)
      delete out.dirty[`w:${id}`];
    }
  });
  remote.cw.forEach((r) => {
    const l = out.cw[r.level];
    const rp = { level: r.level, grid: r.grid, reveals: r.reveals || 0, completedOn: r.completedOn || null };
    let take = !l;
    if (l && rp.completedOn && (!l.completedOn || rp.completedOn <= l.completedOn)) take = true;
    else if (l && !l.completedOn && !rp.completedOn && letters(rp.grid) > letters(l.grid)) take = true;
    if (take) {
      out.cw[r.level] = { ...rp, reveals: Math.max(rp.reveals, l ? l.reveals || 0 : 0) };
      delete out.dirty[`c:${r.level}`];
    } else if (l && ((rp.completedOn && l.completedOn) || (rp.grid === l.grid && rp.reveals >= (l.reveals || 0)))) {
      delete out.dirty[`c:${r.level}`]; // nothing new to send
    }
  });
  if (remote.clueLang && !out.dirty.p) out.clueLang = remote.clueLang === 'h' ? 'h' : 'e';
  return out;
}
