/* Tests for Murli Games (Wordle + Crossword).
   Run: npm run test:games
     Part 1 (always): game rules, content checks and spec acceptance tests T1-T15 that the app decides.
     Part 2 (when FIRESTORE_EMULATOR=host:port is set): firestore.rules for the game collections,
       against a local Firestore emulator only. It never touches the live database.
   Start the emulator with the project's rules first, e.g.
     java -jar ~/.cache/firebase/emulators/cloud-firestore-emulator-*.jar --host 127.0.0.1 --port 8085 --rules firestore.rules */
import assert from 'node:assert/strict';
import { CROSSWORD_LEVELS, GAME_WORDS, WORDLE_BANK, WORDLE_START } from '../src/data/murliGames.js';
import * as L from '../src/games/logic.js';
import { MURLI_WORDS } from '../src/data/murliWords.js';

let passed = 0;
const failed = [];
async function test(name, fn) {
  try {
    await fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed.push(name);
    console.log(`  ✗ ${name}\n    ${e.message.split('\n').join('\n    ')}`);
  }
}
const IST = (s) => Date.parse(`${s}+05:30`); // India wall-clock time -> ms

console.log('\nMurli Games: rules of the games');

await test('T1 phone: "+91 98765 43210" -> 9876543210, "12345" rejected', () => {
  assert.equal(L.normalizePhone('+91 98765 43210'), '9876543210');
  assert.equal(L.normalizePhone('919876543210'), '9876543210');
  assert.equal(L.normalizePhone('12345'), null);
  assert.equal(L.normalizePhone('5876543210'), null);
});

await test('T2 same day number and same word for everyone on a date', () => {
  assert.equal(L.wordleDayNumber('2026-12-12'), 1);
  assert.equal(L.wordleDayNumber('2026-12-13'), 2);
  // pure function of (mode, date): two players get the same entry
  assert.deepEqual(L.dailyEntry('en', '2026-12-20'), L.dailyEntry('en', '2026-12-20'));
  assert.notEqual(L.dailyEntry('en', '2026-12-20')[0], L.dailyEntry('hg', '2026-12-20')[0] + 'x');
});

await test('T3 midnight India time: 23:59:59 -> 00:00:01 moves to the next day', () => {
  const a = L.istToday(IST('2026-12-12T23:59:59'));
  const b = L.istToday(IST('2026-12-13T00:00:01'));
  assert.equal(a, '2026-12-12');
  assert.equal(b, '2026-12-13');
  assert.equal(L.wordleDayNumber(b), L.wordleDayNumber(a) + 1);
  assert.equal(L.untilNextDay(IST('2026-12-12T23:59:59')), '00:00:01');
  assert.equal(L.untilNextDay(IST('2026-12-13T00:00:00')), '24:00:00');
});

await test('T4 colours: KEBAB/ABBEY = ppcpa, DRAMA/ARRAY = pcapa (repeated letters)', () => {
  assert.equal(L.evaluate('ABBEY', 'KEBAB'), 'ppcpa');
  assert.equal(L.evaluate('ARRAY', 'DRAMA'), 'pcapa');
  assert.equal(L.evaluate('PEACE', 'PEACE'), 'ccccc');
  assert.equal(L.evaluate('LLLLL', 'HELLO'), 'aacca');
});

await test('T5 six wrong guesses = lost; a 7th is not allowed', () => {
  const g = ['AAAAA', 'BBBBB', 'CCCCC', 'DDDDD', 'FFFFF'];
  assert.equal(L.wordleStatus(g, 'PEACE'), 'in_progress');
  assert.equal(L.wordleStatus([...g, 'GGGGG'], 'PEACE'), 'lost');
  assert.equal(L.wordleStatus([...g, 'PEACE'], 'PEACE'), 'won');
});

await test('T6/T7 (app side) guesses must be 5 letters A-Z; streak counts only saved daily wins', () => {
  assert.ok(L.isGuess('PEACE'));
  assert.ok(!L.isGuess('PEAC'));
  assert.ok(!L.isGuess('peace'));
  assert.ok(!L.isGuess('PEAC3'));
  // practice is never in `plays`, so it can never change a streak
  assert.deepEqual(L.streakStats(L.wordleWinDays([]), '2026-12-12'), { current: 0, best: 0, doneToday: false });
});

await test('T8 won 10 and 11 Dec: on 12 Dec streak 2, not done today; on 13 Dec current 0, best 2', () => {
  const plays = [
    { date: '2026-12-10', mode: 'en', status: 'won', guesses: ['X', 'Y'] },
    { date: '2026-12-11', mode: 'hg', status: 'won', guesses: ['X'] },
    { date: '2026-12-11', mode: 'en', status: 'lost', guesses: [] },
  ];
  const days = L.wordleWinDays(plays);
  assert.deepEqual(L.streakStats(days, '2026-12-12'), { current: 2, best: 2, doneToday: false });
  assert.deepEqual(L.streakStats(days, '2026-12-13'), { current: 0, best: 2, doneToday: false });
  assert.deepEqual(L.streakStats([...days, '2026-12-12'], '2026-12-12'), { current: 3, best: 3, doneToday: true });
});

await test('avg tries per mode: over wins only, 1 decimal, "–" with none', () => {
  const plays = [
    { date: 'a', mode: 'en', status: 'won', guesses: [1, 2, 3] },
    { date: 'b', mode: 'en', status: 'won', guesses: [1, 2, 3, 4] },
    { date: 'c', mode: 'en', status: 'lost', guesses: [1, 2, 3, 4, 5, 6] },
    { date: 'd', mode: 'en', status: 'in_progress', guesses: [1] },
  ];
  assert.deepEqual(L.wordleModeStats(plays, 'en'), { played: 3, won: 2, avg: '3.5' });
  assert.deepEqual(L.wordleModeStats(plays, 'hg'), { played: 0, won: 0, avg: '–' });
});

await test('14-day dots end today, oldest first', () => {
  const d = L.lastDays(['2026-12-12', '2026-11-28'], '2026-12-12');
  assert.equal(d.length, 14);
  assert.equal(d[0].key, '2026-11-29');
  assert.equal(d[13].key, '2026-12-12');
  assert.ok(d[13].won && d[13].today);
  assert.ok(!d.some((x) => x.key === '2026-11-28'));
});

await test('daily schedule: round 1 matches the prototype; new round reshuffles without a repeat at the seam', () => {
  // prototype: dailyEntry(mode, ds) = bank[perm(n, seed)[(day - start) % n]]
  for (const [mode, seed] of [['en', 2202], ['hg', 3303]]) {
    const bank = L.bankOf(mode);
    const p = L.perm(bank.length, seed);
    for (let i = 0; i < bank.length; i++) {
      const day = L.shiftKey(WORDLE_START, i); // a replaced word counts from its date on
      assert.equal(L.dailyEntry(mode, day)[0], L.bankOf(mode, day)[p[i]][0], `${mode} day ${i + 1}`);
    }
    for (let r = 1; r < 12; r++) {
      const last = L.dailyEntry(mode, L.shiftKey(WORDLE_START, r * bank.length - 1))[0];
      const first = L.dailyEntry(mode, L.shiftKey(WORDLE_START, r * bank.length))[0];
      assert.notEqual(first, last, `${mode} round ${r + 1} starts with the word that ended round ${r}`);
      // every word once per round
      const words = new Set();
      for (let i = 0; i < bank.length; i++) words.add(L.dailyEntry(mode, L.shiftKey(WORDLE_START, r * bank.length + i))[0]);
      assert.equal(words.size, bank.length);
    }
  }
});

await test('practice word: from the bank, never the same word twice in a row', () => {
  let prev = null;
  for (let i = 0; i < 200; i++) {
    const e = L.practiceEntry('hg', prev);
    assert.ok(L.bankOf('hg').some((b) => b[0] === e[0]));
    assert.notEqual(e[0], prev);
    prev = e[0];
  }
});

await test('keyboard colours: green beats yellow beats grey', () => {
  const k = L.keyColours(['ABBEY', 'KEBAB'], 'KEBAB');
  assert.equal(k.B, 'c');
  assert.equal(k.Y, 'a');
});

console.log('\nMurli Games: content (seed v1.0)');

await test('154 words, 39 + 42 Wordle words, 12 levels', () => {
  // 146 of seed v1.0, less 9 that are not murli words, plus 17 murli words in their place (21 Dec 2026)
  assert.equal(Object.keys(GAME_WORDS).length, 154);
  assert.equal(WORDLE_BANK.en.length, 39);
  assert.equal(WORDLE_BANK.hg.length, 42);
  assert.equal(CROSSWORD_LEVELS.length, 12);
});

await test('every Wordle word is 5 capital letters, has clues, and its murli line names it', () => {
  for (const m of ['en', 'hg']) {
    assert.equal(L.bankOf(m).length, WORDLE_BANK[m].length, `${m}: a bank word was dropped`);
    for (const [w, line] of WORDLE_BANK[m]) {
      assert.ok(/^[A-Z]{5}$/.test(w), w);
      assert.ok(GAME_WORDS[w][1] && GAME_WORDS[w][2], `${w} clues`);
      assert.ok(new RegExp(`\\b${w}\\b`, 'i').test(line), `${w} not in its murli line`);
    }
  }
});

await test('every crossword level fits its grid, crossings agree, all words have clues', () => {
  for (let n = 1; n <= 12; n++) {
    const p = CROSSWORD_LEVELS[n - 1];
    const seen = {};
    for (const [w, d, r, c] of p.words) {
      assert.ok(GAME_WORDS[w], `level ${n}: ${w} has no clue`);
      for (let k = 0; k < w.length; k++) {
        const rr = r + (d === 'D' ? k : 0);
        const cc = c + (d === 'A' ? k : 0);
        assert.ok(rr < p.rows && cc < p.cols, `level ${n}: ${w} leaves the grid`);
        const at = `${rr},${cc}`;
        assert.ok(!seen[at] || seen[at] === w[k], `level ${n}: ${w} clashes at ${at}`);
        seen[at] = w[k];
      }
    }
    const m = L.cwModel(n);
    assert.equal(m.order.length, p.words.length);
    assert.ok(m.words.every((w) => w.num > 0), `level ${n}: a word has no number`);
  }
});

await test('level 1 matches Appendix A: grids, numbers and clue order', () => {
  const m = L.cwModel(1);
  assert.equal(L.emptyGrid(m), '#_###_____#_##_#____');
  assert.equal(L.solutionGrid(m), '#Y###RAHAM#A##O#DUKH');
  assert.equal(m.cells[0][1].num, 1);
  assert.equal(m.cells[1][0].num, 2);
  assert.equal(m.cells[1][4].num, 3);
  assert.equal(m.cells[3][1].num, 4);
  const list = m.order.map((i) => `${m.words[i].num}${m.words[i].d}`);
  assert.deepEqual(list, ['2A', '4A', '1D', '3D']);
});

console.log('\nMurli Games: guesses must be murli words');

await test('random letters like AEDSF are not accepted; real murli words are', () => {
  assert.equal(L.isMurliGuess('AEDSF', MURLI_WORDS), false);
  assert.equal(L.isMurliGuess('QQQQQ', MURLI_WORDS), false);
  for (const w of ['PEACE', 'WORLD', 'SWARG', 'GYAAN', 'MURLI']) assert.equal(L.isMurliGuess(w, MURLI_WORDS), true, w);
  assert.equal(L.isMurliGuess('PEAC', MURLI_WORDS), false); // 4 letters
  assert.equal(L.isMurliGuess('AEDSF', null), true); // list not loaded: never block the game
});

await test('every Wordle answer is a word found in past murlis', () => {
  const notFound = [...L.bankOf('en'), ...L.bankOf('hg')].map((e) => e[0]).filter((w) => !MURLI_WORDS.has(w));
  assert.deepEqual(notFound, []);
});

await test('suggestions after a non-murli guess: right spelling, never the answer, real murli words', () => {
  for (const [mode, tag] of [['en', 'e'], ['hg', 'h']]) {
    for (let i = 0; i < 30; i++) {
      const answer = L.dailyEntry(mode, L.shiftKey('2026-12-12', i))[0];
      const picks = L.murliSuggestions('QWERT', mode, answer);
      assert.equal(picks.length, 3);
      assert.equal(new Set(picks).size, 3);
      for (const w of picks) {
        assert.ok(w !== answer && GAME_WORDS[w][0] === tag && L.isMurliGuess(w, MURLI_WORDS), `${mode} ${w}`);
      }
    }
  }
  // words sharing letters with the guess come first
  assert.ok(L.murliSuggestions('PEACX', 'en', 'DRAMA', 1, () => 0)[0].split('').filter((c) => 'PEACX'.includes(c)).length >= 4);
});

await test('replaced words: days already played keep their word, later days get the new one', () => {
  assert.equal(L.dailyEntry('hg', '2026-12-13')[0], 'MAMTA');
  assert.equal(L.dailyEntry('hg', '2026-12-21')[0], 'TAPAS');
  // the same place in the next round, after 22 Dec
  const n = L.bankOf('hg').length;
  const later = Array.from({ length: 2 * n }, (_, i) => L.dailyEntry('hg', L.shiftKey('2026-12-22', i))[0]);
  assert.ok(later.includes('MALIK') && later.includes('SAHAJ'));
  assert.ok(!later.includes('MAMTA') && !later.includes('TAPAS'));
  // every other day of 12-21 Dec keeps its word
  assert.deepEqual(
    ['2026-12-12', '2026-12-14', '2026-12-20'].map((d) => L.dailyEntry('hg', d)[0]),
    ['JAGAT', 'KRIPA', 'LAGAN'],
  );
});

await test('the murli word list is big enough to guess with', () => {
  assert.ok(MURLI_WORDS.size > 2000, `only ${MURLI_WORDS.size} words`);
});

console.log('\nMurli Games: crossword play');

await test('T9 level 2 is locked until level 1 is done', () => {
  assert.equal(L.levelState(1, new Set()), 'open');
  assert.equal(L.levelState(2, new Set()), 'locked');
  assert.equal(L.levelState(2, new Set([1])), 'open');
  assert.equal(L.levelState(1, new Set([1])), 'done');
});

await test('T10 check lists only the wrong letter, not the empty square', () => {
  const m = L.cwModel(1);
  let g = L.emptyGrid(m);
  g = L.setCell(m, g, 1, 0, 'R'); // right
  g = L.setCell(m, g, 1, 1, 'X'); // wrong
  assert.deepEqual(L.wrongCells(m, g), [[1, 1]]);
});

await test('T11 reveal on a correct square: no change; on wrong or empty: fills it', () => {
  const m = L.cwModel(1);
  let g = L.setCell(m, L.emptyGrid(m), 1, 0, 'R');
  assert.deepEqual(L.revealCell(m, g, 1, 0), { grid: g, changed: false });
  const r1 = L.revealCell(m, g, 1, 1);
  assert.ok(r1.changed);
  assert.equal(r1.grid[6], 'A');
  g = L.setCell(m, g, 1, 2, 'Z');
  assert.ok(L.revealCell(m, g, 1, 2).changed);
  assert.equal(L.revealCell(m, g, 0, 0).changed, false); // a block
});

await test('T12 fixing the last square completes the level; T13 two levels the same day = one streak day', () => {
  const m = L.cwModel(1);
  let g = L.solutionGrid(m).replace('DUKH', 'DUKX');
  assert.ok(!L.isSolved(m, g));
  g = L.setCell(m, g, 3, 4, 'H');
  assert.ok(L.isSolved(m, g));
  const progress = [
    { level: 1, completedOn: '2026-12-12' },
    { level: 2, completedOn: '2026-12-12' },
    { level: 3, completedOn: null },
  ];
  assert.deepEqual(L.crosswordDoneDays(progress), ['2026-12-12']);
  assert.equal(L.streakStats(L.crosswordDoneDays(progress), '2026-12-12').current, 1);
});

await test('grid edits keep blocks; bad saved grids are refused', () => {
  const m = L.cwModel(1);
  const g = L.emptyGrid(m);
  assert.equal(L.setCell(m, g, 0, 0, 'A'), g); // block stays
  assert.equal(L.setCell(m, g, 0, 1, 'y')[1], 'Y');
  assert.equal(L.setCell(m, L.setCell(m, g, 0, 1, 'Y'), 0, 1, ''), g);
  assert.ok(L.gridFits(m, g));
  assert.ok(!L.gridFits(m, g.slice(1)));
  assert.ok(!L.gridFits(m, 'Y' + g.slice(1))); // letter on a block
});

console.log('\nMurli Games: joining this phone with Firestore');

const local = (over = {}) => ({ wordle: {}, cw: {}, clueLang: 'e', dirty: {}, ...over });

await test('T14 (app side) a completed level from Firestore wins and keeps its first date', () => {
  const l = local({ cw: { 1: { level: 1, grid: '#Y###RA___#_##_#____', reveals: 0, completedOn: null } }, dirty: { 'c:1': 1 } });
  const r = { wordle: [], cw: [{ level: 1, grid: '#Y###RAHAM#A##O#DUKH', reveals: 2, completedOn: '2026-12-10' }], clueLang: null };
  const out = L.mergeGames(l, r);
  assert.equal(out.cw[1].completedOn, '2026-12-10');
  assert.equal(out.cw[1].reveals, 2);
  assert.ok(!out.dirty['c:1']);
});

await test('unsent progress on this phone is kept and stays marked to send', () => {
  const l = local({
    wordle: { '2026-12-12_en': { date: '2026-12-12', mode: 'en', guesses: ['AAAAA', 'BBBBB'], status: 'in_progress' } },
    dirty: { 'w:2026-12-12_en': 5 },
  });
  const r = { wordle: [{ date: '2026-12-12', mode: 'en', guesses: ['AAAAA'], status: 'in_progress' }], cw: [], clueLang: null };
  const out = L.mergeGames(l, r);
  assert.equal(out.wordle['2026-12-12_en'].guesses.length, 2);
  assert.ok(out.dirty['w:2026-12-12_en']);
  // Firestore already has it all: nothing left to send
  const same = L.mergeGames(l, { ...r, wordle: [{ ...r.wordle[0], guesses: ['AAAAA', 'BBBBB'] }] });
  assert.ok(!same.dirty['w:2026-12-12_en']);
});

await test('T15 clue language from Firestore is used on a new phone, unless this phone changed it unsent', () => {
  assert.equal(L.mergeGames(local(), { wordle: [], cw: [], clueLang: 'h' }).clueLang, 'h');
  assert.equal(L.mergeGames(local({ clueLang: 'e', dirty: { p: 1 } }), { wordle: [], cw: [], clueLang: 'h' }).clueLang, 'e');
  assert.equal(L.clueOf('SAGAR', 'h'), GAME_WORDS.SAGAR[2]);
  assert.equal(L.clueOf('SAGAR', 'e'), GAME_WORDS.SAGAR[1]);
});

/* ---------------- Part 2: firestore.rules on the emulator ---------------- */

const emu = process.env.FIRESTORE_EMULATOR;
if (!emu) {
  console.log('\n(Firestore rules tests skipped: set FIRESTORE_EMULATOR=127.0.0.1:8085 with the emulator running.)');
} else {
  console.log(`\nMurli Games: firestore.rules on the emulator at ${emu}`);
  const { initializeApp } = await import('firebase/app');
  const fs = await import('firebase/firestore');
  const app = initializeApp({ projectId: 'gyan-seedhi', apiKey: 'test' }, 'games-rules-test');
  fs.setLogLevel('silent'); // refused writes are expected here
  const db = fs.getFirestore(app);
  const [host, port] = emu.split(':');
  fs.connectFirestoreEmulator(db, host, Number(port));
  // the emulator only: never a real project
  assert.ok(['127.0.0.1', 'localhost'].includes(host), 'rules tests run against a local emulator only');
  // start and end with an empty emulator, so every run is the same and nothing is left behind
  const wipe = () =>
    fetch(`http://${emu}/emulator/v1/projects/gyan-seedhi/databases/(default)/documents`, { method: 'DELETE' }).then((r) =>
      assert.ok(r.ok, `could not clear the emulator (${r.status})`),
    );
  await wipe();

  const today = L.istToday();
  const yday = L.shiftKey(today, -1);
  const P = '9876500001';
  const put = (col, id, data) => fs.setDoc(fs.doc(db, col, id), data);
  const ok = async (p) => p;
  const denied = async (p) => {
    try {
      await p;
    } catch (e) {
      if (e.code === 'permission-denied') return;
      throw e;
    }
    throw new Error('write was allowed but should be refused');
  };
  const W = (date, mode, guesses, status, mobile = P) => ({ mobile, date, mode, guesses, status, updatedAt: fs.serverTimestamp() });
  const C = (level, grid, reveals = 0, completedOn, mobile = P) => ({
    mobile, level, grid, reveals, updatedAt: fs.serverTimestamp(), ...(completedOn ? { completedOn } : {}),
  });

  await test('Wordle: first guess today saves; more guesses update', async () => {
    await ok(put('game_wordle', `${P}_${today}_en`, W(today, 'en', ['AAAAA'], 'in_progress')));
    await ok(put('game_wordle', `${P}_${today}_en`, W(today, 'en', ['AAAAA', 'BBBBB'], 'in_progress')));
  });
  await test('T3/DAY_CHANGED: a play for yesterday is refused', async () => {
    await denied(put('game_wordle', `${P}_${yday}_hg`, W(yday, 'hg', ['AAAAA'], 'in_progress')));
  });
  await test('T5: 7 guesses refused; lost needs 6 guesses', async () => {
    const six = ['AAAAA', 'BBBBB', 'CCCCC', 'DDDDD', 'FFFFF', 'GGGGG'];
    await denied(put('game_wordle', `${P}_${today}_hg`, W(today, 'hg', [...six, 'HHHHH'], 'lost')));
    await denied(put('game_wordle', `${P}_${today}_hg`, W(today, 'hg', ['AAAAA'], 'lost')));
    await ok(put('game_wordle', `${P}_${today}_hg`, W(today, 'hg', six, 'lost')));
  });
  await test('T6/ALREADY_FINISHED: a finished word never changes; the other mode still plays', async () => {
    await ok(put('game_wordle', `${P}_${today}_en`, W(today, 'en', ['AAAAA', 'BBBBB', 'PEACE'], 'won')));
    await denied(put('game_wordle', `${P}_${today}_en`, W(today, 'en', ['AAAAA', 'BBBBB', 'PEACE', 'XXXXX'], 'won')));
    const P2 = '9876500002';
    await ok(put('game_wordle', `${P2}_${today}_hg`, W(today, 'hg', ['AAAAA'], 'in_progress', P2)));
  });
  await test('Wordle: wrong id, bad mode, extra field, fewer guesses are refused', async () => {
    await denied(put('game_wordle', `${P}_${today}_xx`, W(today, 'xx', ['AAAAA'], 'in_progress')));
    await denied(put('game_wordle', `9999_${today}_en`, W(today, 'en', ['AAAAA'], 'in_progress')));
    await denied(put('game_wordle', `${P}_${today}_en`, { ...W(today, 'en', ['AAAAA'], 'in_progress'), points: 5 }));
    const P3 = '9876500003';
    await ok(put('game_wordle', `${P3}_${today}_en`, W(today, 'en', ['AAAAA', 'BBBBB'], 'in_progress', P3)));
    await denied(put('game_wordle', `${P3}_${today}_en`, W(today, 'en', ['AAAAA'], 'in_progress', P3)));
  });

  const m1 = L.cwModel(1);
  await test('T9/LOCKED: level 2 refused until level 1 is completed', async () => {
    const m2 = L.cwModel(2);
    await denied(put('game_cw', `${P}_2`, C(2, L.emptyGrid(m2))));
    await ok(put('game_cw', `${P}_1`, C(1, L.emptyGrid(m1))));
    await denied(put('game_cw', `${P}_2`, C(2, L.emptyGrid(m2))));
    await ok(put('game_cw', `${P}_1`, C(1, L.solutionGrid(m1), 1, today)));
    await ok(put('game_cw', `${P}_2`, C(2, L.emptyGrid(m2))));
  });
  await test('T14: a completed level is read-only', async () => {
    await denied(put('game_cw', `${P}_1`, C(1, L.solutionGrid(m1), 1, today)));
    await denied(put('game_cw', `${P}_1`, C(1, L.emptyGrid(m1), 1)));
  });
  await test('crossword: completion needs a full grid; reveals never go down; bad grids refused', async () => {
    const P4 = '9876500004';
    await denied(put('game_cw', `${P4}_1`, C(1, L.emptyGrid(m1), 0, today, P4)));
    await ok(put('game_cw', `${P4}_1`, C(1, L.emptyGrid(m1), 2, undefined, P4)));
    await denied(put('game_cw', `${P4}_1`, C(1, L.emptyGrid(m1), 1, undefined, P4)));
    await denied(put('game_cw', `${P4}_1`, C(1, 'abc', 2, undefined, P4)));
    await denied(put('game_cw', `${P4}_13`, C(13, L.emptyGrid(m1), 0, undefined, P4)));
  });
  await test('T15: clue language saves as e or h only', async () => {
    await ok(put('game_profile', P, { mobile: P, clueLang: 'h', updatedAt: fs.serverTimestamp() }));
    await denied(put('game_profile', P, { mobile: P, clueLang: 'x', updatedAt: fs.serverTimestamp() }));
    await denied(put('game_profile', P, { mobile: '9876500009', clueLang: 'e', updatedAt: fs.serverTimestamp() }));
    const snap = await fs.getDocs(fs.query(fs.collection(db, 'game_profile'), fs.where('mobile', '==', P)));
    assert.equal(snap.docs[0].data().clueLang, 'h');
  });
  await test('no deletes from the app', async () => {
    await denied(fs.deleteDoc(fs.doc(db, 'game_cw', `${P}_1`)));
  });
  await fs.terminate(db);
  await wipe();
}

console.log(`\n${passed} passed, ${failed.length} failed`);
if (failed.length) process.exit(1);
