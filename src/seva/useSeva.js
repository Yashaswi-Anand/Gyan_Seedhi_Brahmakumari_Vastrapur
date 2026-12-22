/* React state for the signed-in person's Mansa Seva: loads this phone's copy at once, joins
   Firestore's copy in the background, and saves every change (phone first, then Firestore). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { todayKey } from '@/utils/date';
import {
  activeProgram,
  afterSaved,
  checkEntry,
  checkProgram,
  entriesOf,
  historyOf,
  mergeSeva,
  programList,
  progressOf,
  withEntry,
  withNewProgram,
  withoutEntry,
  withProgramChange,
  withTheme,
} from './logic';
import { fetchRemote, flush, loadLocal, saveLocal } from './sevaRepo';
import { DEFAULT_THEME, themeOf } from './themes';

export function useSeva(mobile) {
  const [state, setState] = useState(() => loadLocal(mobile));
  const [synced, setSynced] = useState(false);
  const ref = useRef(state);
  ref.current = state;

  // one Firestore save at a time, always of the newest state
  const flushing = useRef(false);
  const again = useRef(false);
  const runFlush = useCallback(() => {
    if (flushing.current) {
      again.current = true;
      return;
    }
    flushing.current = true;
    const sent = ref.current;
    flush(mobile, sent)
      .then((done) => {
        if (!done.length) return;
        const after = afterSaved(ref.current, sent, done);
        ref.current = after;
        saveLocal(mobile, after);
        setState(after);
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
      setState(next);
      runFlush();
    },
    [mobile, runFlush],
  );

  // join Firestore's copy once per opening, then send anything left over from offline use
  useEffect(() => {
    let alive = true;
    const local = loadLocal(mobile);
    ref.current = local;
    setState(local);
    setSynced(false);
    fetchRemote(mobile)
      .then((remote) => alive && commit(mergeSeva(ref.current, remote, todayKey())))
      .catch(() => alive && commit(ref.current)) // offline: carry on with this phone's copy
      .finally(() => alive && setSynced(true));
    const onOnline = () => commit(ref.current);
    window.addEventListener('online', onOnline);
    return () => {
      alive = false;
      window.removeEventListener('online', onOnline);
    };
  }, [mobile, commit]);

  /* ---------- what the screens read ---------- */

  const view = useMemo(() => {
    const today = todayKey();
    const program = activeProgram(state);
    const entries = program ? entriesOf(state, program.id) : [];
    const earlier = programList(state)
      .filter((p) => !program || p.id !== program.id)
      .map((p) => ({ program: p, progress: progressOf(p, entriesOf(state, p.id), today) }));
    return {
      today,
      program,
      entries,
      progress: program ? progressOf(program, entries, today) : null,
      history: historyOf(entries),
      earlier,
      // the theme of the running program; otherwise the one chosen for the next program
      themeId: themeOf(program && !program.completedOn ? program.theme : state.theme || (program && program.theme)).id,
    };
  }, [state]);

  /* ---------- actions (each works on the newest saved state) ---------- */

  const selectTheme = useCallback((id) => commit(withTheme(ref.current, themeOf(id).id)), [commit]);

  /**
   * Saves the Program form: changes the running program, or starts a new one when there is none,
   * the last one is completed, or `asNew` is set. Returns { ok, errors, created }.
   */
  const saveProgram = useCallback(
    (input, { asNew = false } = {}) => {
      const cur = ref.current;
      const active = activeProgram(cur);
      const editing = active && !active.completedOn && !asNew ? active : null;
      const res = checkProgram(input, editing, editing ? entriesOf(cur, editing.id) : []);
      if (!res.ok) return { ok: false, errors: res.errors };
      if (editing) {
        commit(withProgramChange(cur, editing.id, res.value));
        return { ok: true, created: false };
      }
      const theme = themeOf(cur.theme || (active && active.theme) || DEFAULT_THEME).id;
      commit(withNewProgram(cur, res.value, theme).state);
      return { ok: true, created: true };
    },
    [commit],
  );

  /** Adds hours to the running program. Returns { ok, error, left, completedNow }. */
  const addHours = useCallback(
    (input) => {
      const cur = ref.current;
      const today = todayKey();
      const program = activeProgram(cur);
      const res = checkEntry(input, program, program ? entriesOf(cur, program.id) : [], today);
      if (!res.ok) return res;
      const out = withEntry(cur, program.id, res.value, today);
      commit(out.state);
      return { ok: true, completedNow: out.completedNow };
    },
    [commit],
  );

  const removeEntry = useCallback((id) => commit(withoutEntry(ref.current, id)), [commit]);

  return { ...view, synced, selectTheme, saveProgram, addHours, removeEntry };
}
