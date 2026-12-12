/* React state for the signed-in player's Murli Games: loads this phone's copy at once,
   joins Firestore's copy in the background, and saves every change (phone first, then Firestore). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fetchRemote, flush, loadLocal, saveLocal } from './gamesRepo';
import {
  cwModel,
  crosswordDoneDays,
  emptyGrid,
  evaluate,
  gridFits,
  istToday,
  isGuess,
  isSolved,
  levelState,
  MAX_TRIES,
  mergeGames,
  revealCell,
  setCell,
  streakStats,
  wordleStatus,
  wordleWinDays,
} from './logic';

export function useGames(mobile) {
  const [games, setGames] = useState(() => loadLocal(mobile));
  const [synced, setSynced] = useState(false);
  const ref = useRef(games);
  ref.current = games;

  // One Firestore save at a time, always of the newest state, so an older grid never lands after a newer one.
  const flushing = useRef(false);
  const again = useRef(false);
  const runFlush = useCallback(() => {
    if (flushing.current) {
      again.current = true;
      return;
    }
    flushing.current = true;
    const snap = ref.current;
    flush(mobile, snap)
      .then((done) => {
        if (!done.length) return;
        const cur = ref.current;
        const dirty = { ...cur.dirty };
        done.forEach((k) => {
          if (cur.dirty[k] === snap.dirty[k]) delete dirty[k]; // unchanged since this write
        });
        const after = { ...cur, dirty };
        ref.current = after;
        saveLocal(mobile, after);
        setGames(after);
      })
      .catch(() => {})
      .finally(() => {
        flushing.current = false;
        if (again.current) {
          again.current = false;
          runFlush();
        }
      });
  }, [mobile]);

  /** Applies a change, saves it on the phone, then sends what Firestore still needs. */
  const commit = useCallback(
    (next) => {
      ref.current = next;
      saveLocal(mobile, next);
      setGames(next);
      runFlush();
    },
    [mobile, runFlush],
  );

  // join Firestore's copy once per opening, then send anything left over from offline play
  useEffect(() => {
    let alive = true;
    const local = loadLocal(mobile);
    ref.current = local;
    setGames(local);
    setSynced(false);
    fetchRemote(mobile)
      .then((remote) => {
        if (!alive) return;
        const merged = mergeGames(ref.current, remote);
        commit(merged);
      })
      .catch(() => {
        if (alive) commit(ref.current); // offline: keep playing on this phone
      })
      .finally(() => alive && setSynced(true));
    const onOnline = () => commit(ref.current);
    window.addEventListener('online', onOnline);
    return () => {
      alive = false;
      window.removeEventListener('online', onOnline);
    };
  }, [mobile, commit]);

  const stamp = () => Date.now();

  /* ---------- Wordle ---------- */

  const wordlePlay = useCallback(
    (date, mode) => games.wordle[`${date}_${mode}`] || { date, mode, guesses: [], status: 'in_progress' },
    [games],
  );

  /**
   * Adds a guess to today's word of the day.
   * Returns { ok, error, colours, status }. error: BAD_GUESS, ALREADY_FINISHED or DAY_CHANGED.
   */
  const submitGuess = useCallback(
    (mode, guess, playDate, word) => {
      const today = istToday();
      if (playDate !== today) return { ok: false, error: 'DAY_CHANGED' };
      const g = String(guess || '').toUpperCase();
      if (!isGuess(g)) return { ok: false, error: 'BAD_GUESS' };
      const cur = ref.current;
      const id = `${today}_${mode}`;
      const play = cur.wordle[id] || { date: today, mode, guesses: [], status: 'in_progress' };
      if (play.status !== 'in_progress' || play.guesses.length >= MAX_TRIES) return { ok: false, error: 'ALREADY_FINISHED' };
      const guesses = [...play.guesses, g];
      const status = wordleStatus(guesses, word);
      commit({
        ...cur,
        wordle: { ...cur.wordle, [id]: { date: today, mode, guesses, status } },
        dirty: { ...cur.dirty, [`w:${id}`]: stamp() },
      });
      return { ok: true, colours: evaluate(g, word), status, tries: guesses.length };
    },
    [commit],
  );

  /* ---------- crossword ---------- */

  const doneSet = useMemo(
    () => new Set(Object.values(games.cw).filter((p) => p.completedOn).map((p) => p.level)),
    [games],
  );

  /** Opens a level: { model, grid, reveals, completed } or { error: 'LOCKED' }. Creates its progress row. */
  const openLevel = useCallback(
    (level) => {
      const cur = ref.current;
      const done = new Set(Object.values(cur.cw).filter((p) => p.completedOn).map((p) => p.level));
      if (levelState(level, done) === 'locked') return { error: 'LOCKED' };
      const model = cwModel(level);
      let p = cur.cw[level];
      if (!p || !gridFits(model, p.grid)) {
        p = { level, grid: emptyGrid(model), reveals: 0, completedOn: null };
        commit({ ...cur, cw: { ...cur.cw, [level]: p }, dirty: { ...cur.dirty, [`c:${level}`]: stamp() } });
      }
      return { model, grid: p.grid, reveals: p.reveals || 0, completed: !!p.completedOn };
    },
    [commit],
  );

  /** Saves a new grid for a level (typing, deleting or a reveal); marks completion once. */
  const saveGrid = useCallback(
    (model, grid, { revealed = false } = {}) => {
      const cur = ref.current;
      const p = cur.cw[model.level];
      if (!p || p.completedOn || !gridFits(model, grid)) return { ok: false, completed: !!(p && p.completedOn) };
      const solved = isSolved(model, grid);
      const np = {
        ...p,
        grid,
        reveals: (p.reveals || 0) + (revealed ? 1 : 0),
        completedOn: solved ? istToday() : null,
      };
      commit({ ...cur, cw: { ...cur.cw, [model.level]: np }, dirty: { ...cur.dirty, [`c:${model.level}`]: stamp() } });
      return { ok: true, completed: solved, reveals: np.reveals };
    },
    [commit],
  );

  const typeLetter = useCallback(
    (model, grid, r, c, letter) => saveGrid(model, setCell(model, grid, r, c, letter)),
    [saveGrid],
  );

  /** Reveal letter: counts only when the square changed. */
  const reveal = useCallback(
    (model, grid, r, c) => {
      const res = revealCell(model, grid, r, c);
      if (!res.changed) return { noChange: true, grid };
      const s = saveGrid(model, res.grid, { revealed: true });
      return { noChange: false, grid: res.grid, ...s };
    },
    [saveGrid],
  );

  /* ---------- clue language (both games) ---------- */

  const setClueLang = useCallback(
    (lang) => {
      const cur = ref.current;
      const l = lang === 'h' ? 'h' : 'e';
      if (cur.clueLang === l) return;
      commit({ ...cur, clueLang: l, dirty: { ...cur.dirty, p: stamp() } });
    },
    [commit],
  );

  /* ---------- stats ---------- */

  const stats = useMemo(() => {
    const today = istToday();
    const plays = Object.values(games.wordle);
    const progress = Object.values(games.cw);
    return {
      today,
      plays,
      progress,
      wordle: streakStats(wordleWinDays(plays), today),
      crossword: streakStats(crosswordDoneDays(progress), today),
      levelsDone: progress.filter((p) => p.completedOn).length,
    };
  }, [games]);

  return {
    games,
    synced,
    clueLang: games.clueLang,
    setClueLang,
    wordlePlay,
    submitGuess,
    doneSet,
    openLevel,
    typeLetter,
    saveGrid,
    reveal,
    stats,
  };
}
