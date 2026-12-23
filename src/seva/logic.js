/* Mansa Seva: the rules and sums of the module, with no React and no Firestore in it
   (scripts/test-seva.mjs runs this file directly).

   A person keeps "programs" (a sankalp of N hours of mansa seva from a start date) and adds
   "entries" (hours done on a date). Nothing that can be worked out is saved: hours done, hours
   left, the percentage and the expected end date all come from the program and its entries. */

/** Hours of seva a day used to work out the end date, when the program does not set its own. */
export const DEFAULT_DAILY_HOURS = 2;
/** Most hours one program can aim for, and most hours one day can hold. */
export const MAX_TOTAL_HOURS = 100000;
export const MAX_DAY_HOURS = 24;
export const NAME_MAX = 80;
/** Two entries with the same date and hours inside this time are one double tap, not two entries. */
export const DOUBLE_TAP_MS = 2500;

/* ---------- dates ("YYYY-MM-DD" keys) ---------- */

const DAY_MS = 86400000;
export const isDateKey = (s) => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && keyOf(Date.parse(`${s}T00:00:00Z`)) === s;
function keyOf(ms) {
  return new Date(ms).toISOString().slice(0, 10);
}
/** The date `n` days after `key`. */
export const shiftDate = (key, n) => keyOf(Date.parse(`${key}T00:00:00Z`) + n * DAY_MS);
/** Whole days from `a` to `b` (negative when b is earlier). */
export const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY_MS);

/* ---------- hours ---------- */

/** Hours are kept to two decimals; sums are done in hundredths so 0.1 + 0.2 is exactly 0.3. */
const cents = (h) => Math.round(Number(h) * 100);
const fromCents = (c) => c / 100;

/** "2", "1.5", "0,25" -> a number of hours above zero with at most two decimals; null for anything else. */
export function parseHours(v) {
  const s = String(v ?? '').trim().replace(',', '.');
  if (!/^\d{1,6}(\.\d{1,2})?$/.test(s)) return null;
  const n = Number(s);
  return n > 0 ? n : null;
}

/** 2 -> "2", 2.5 -> "2.5", 0.25 -> "0.25". */
export const formatHours = (h) => String(fromCents(cents(h)));

/** 45 -> "45", 12.345 -> "12.3". */
export const formatPercent = (p) => String(Math.round(p * 10) / 10);

/* ---------- a program's dates ---------- */

/** Days the program takes at its daily target: 100 hours at 2 a day = 50 days. */
export function programDays(total, daily) {
  return Math.max(1, Math.ceil(cents(total) / cents(daily)));
}

/** Expected end date; the start date is day 1 (22 Dec + 50 days of seva ends on 9 Feb). */
export function expectedEndDate(start, total, daily) {
  return shiftDate(start, programDays(total, daily) - 1);
}

/* ---------- reading the saved data ---------- */

/** An empty set of a person's seva data. */
export const emptySeva = () => ({ programs: {}, hours: {}, dirty: {} });

/** The programs a person sees: not the deleted ones still waiting for Firestore to remove them. */
const livePrograms = (state) => Object.values(state.programs).filter((p) => !p.deleted);

/** The program shown on the Progress tab: the newest one. */
export function activeProgram(state) {
  const list = livePrograms(state);
  if (!list.length) return null;
  return list.reduce((a, b) => (b.created > a.created || (b.created === a.created && b.id > a.id) ? b : a));
}

/** Every program, newest first. */
export const programList = (state) => livePrograms(state).sort((a, b) => b.created - a.created || (b.id > a.id ? 1 : -1));

/** A program's entries (not the removed ones), newest date first. */
export function entriesOf(state, programId) {
  return Object.values(state.hours)
    .filter((e) => e.program === programId && !e.deleted)
    .sort((a, b) => (a.date === b.date ? b.created - a.created : a.date < b.date ? 1 : -1));
}

/** Total hours in a list of entries. */
export const sumHours = (entries) => fromCents(entries.reduce((n, e) => n + cents(e.hours), 0));

/** Hours already entered for one date. */
export const hoursOn = (entries, date) => sumHours(entries.filter((e) => e.date === date));

/**
 * Everything the Progress tab shows, worked out from the program and its entries.
 * The percentage and "done" never go above the target, even if two phones added the last hours together.
 */
export function progressOf(program, entries, today) {
  const total = cents(program.total);
  const doneRaw = entries.reduce((n, e) => n + cents(e.hours), 0);
  const done = Math.min(doneRaw, total);
  const days = programDays(program.total, program.daily);
  const end = expectedEndDate(program.start, program.total, program.daily);
  return {
    total: fromCents(total),
    done: fromCents(done),
    remaining: fromCents(total - done),
    percent: total ? (done / total) * 100 : 0,
    completed: !!program.completedOn || doneRaw >= total,
    days,
    end,
    today: hoursOn(entries, today),
    daysLeft: Math.max(0, daysBetween(today, end) + 1),
  };
}

/**
 * The staircase on the Progress tab: one step for each day of the program, and a day's hours fill
 * one step (100 hours at 2 a day = 50 steps; 3 hours done = 1 full step and half of the next).
 * Returns { steps, full, part }: how many steps there are, how many are full, and how much of the
 * next one is filled (0 to 1). The last step is smaller when the hours do not divide evenly.
 */
export function stairOf(program, doneHours) {
  const steps = programDays(program.total, program.daily);
  const total = cents(program.total);
  const daily = cents(program.daily);
  const done = Math.max(0, Math.min(cents(doneHours), total));
  if (done >= total) return { steps, full: steps, part: 0 };
  const full = Math.floor(done / daily);
  const room = Math.min(daily, total - full * daily);
  return { steps, full, part: (done - full * daily) / room };
}

/** Date-wise history: [{ date, total, items: [entry] }], newest date first. */
export function historyOf(entries) {
  const out = [];
  for (const e of entries) {
    const last = out[out.length - 1];
    if (last && last.date === e.date) last.items.push(e);
    else out.push({ date: e.date, items: [e] });
  }
  return out.map((d) => ({ ...d, total: sumHours(d.items) }));
}

/* ---------- checking what the person typed ---------- */

/**
 * Checks the Program form. `current` is the program being changed (null for a new one) and
 * `entries` its entries. Returns { ok, errors: { name, start, total, daily }, value }.
 * Error codes: REQUIRED, TOO_LONG, BAD_DATE, AFTER_ENTRY (start date is after hours already added),
 * BAD_HOURS, TOO_MANY, BELOW_DONE (target is not above the hours already done), OVER_DAY.
 */
export function checkProgram(input, current = null, entries = []) {
  const errors = {};
  const name = String(input.name ?? '').trim().replace(/\s+/g, ' ');
  if (!name) errors.name = 'REQUIRED';
  else if (name.length > NAME_MAX) errors.name = 'TOO_LONG';

  const start = input.start;
  if (!isDateKey(start)) errors.start = 'BAD_DATE';
  else if (entries.length && entries.some((e) => e.date < start)) errors.start = 'AFTER_ENTRY';

  const total = parseHours(input.total);
  if (total == null) errors.total = String(input.total ?? '').trim() ? 'BAD_HOURS' : 'REQUIRED';
  else if (total > MAX_TOTAL_HOURS) errors.total = 'TOO_MANY';
  else if (current && cents(total) <= cents(sumHours(entries))) errors.total = 'BELOW_DONE';

  const daily = parseHours(input.daily);
  if (daily == null) errors.daily = String(input.daily ?? '').trim() ? 'BAD_HOURS' : 'REQUIRED';
  else if (daily > MAX_DAY_HOURS) errors.daily = 'OVER_DAY';

  const ok = !Object.keys(errors).length;
  return { ok, errors, value: ok ? { name, start, total, daily } : null };
}

/**
 * Checks one "Add seva hours" entry against the program and what is already saved.
 * Returns { ok, error, value: { date, hours }, left } where `left` is the hours that still fit.
 * Error codes: NO_PROGRAM, COMPLETED, BAD_DATE, FUTURE_DATE, BEFORE_START, BAD_HOURS,
 * OVER_DAY (more than 24 hours on one date), OVER_TARGET (more than the hours left), DUPLICATE.
 */
export function checkEntry(input, program, entries, today, now = Date.now()) {
  if (!program) return { ok: false, error: 'NO_PROGRAM' };
  const total = cents(program.total);
  const done = entries.reduce((n, e) => n + cents(e.hours), 0);
  const left = fromCents(Math.max(0, total - done));
  if (program.completedOn || done >= total) return { ok: false, error: 'COMPLETED', left: 0 };
  const date = input.date;
  if (!isDateKey(date)) return { ok: false, error: 'BAD_DATE', left };
  if (date > today) return { ok: false, error: 'FUTURE_DATE', left };
  if (date < program.start) return { ok: false, error: 'BEFORE_START', left };
  const hours = parseHours(input.hours);
  if (hours == null) return { ok: false, error: 'BAD_HOURS', left };
  if (cents(hours) + cents(hoursOn(entries, date)) > cents(MAX_DAY_HOURS)) return { ok: false, error: 'OVER_DAY', left };
  if (cents(hours) > total - done) return { ok: false, error: 'OVER_TARGET', left };
  if (entries.some((e) => e.date === date && cents(e.hours) === cents(hours) && now - e.created < DOUBLE_TAP_MS)) {
    return { ok: false, error: 'DUPLICATE', left };
  }
  return { ok: true, value: { date, hours }, left };
}

/* ---------- changing the saved data (each returns a new state) ---------- */

/** A short id that is unique on this phone and sorts by time: used for programs and entries. */
export function newId(now = Date.now(), rand = Math.random) {
  return now.toString(36) + Math.floor(rand() * 1679616).toString(36).padStart(4, '0');
}

const touch = (state, key, stamp) => ({ ...state.dirty, [key]: stamp });

/* People could once choose a picture ("theme") for a program. Now every program shows the same
   picture, but Firestore's rules still ask each program for a `theme`, so this fixed value is
   saved there. Programs made earlier keep the value they have; the app no longer reads it. */
const PROGRAM_THEME = 'shivbaba';

/** Adds a new program (checked values from checkProgram) and makes it the active one. */
export function withNewProgram(state, value, now = Date.now(), rand = Math.random) {
  const id = newId(now, rand);
  const newest = Object.values(state.programs).reduce((m, p) => Math.max(m, p.created), 0);
  const program = { id, ...value, theme: PROGRAM_THEME, created: Math.max(now, newest + 1), completedOn: null };
  return { state: { ...state, programs: { ...state.programs, [id]: program }, dirty: touch(state, `p:${id}`, now) }, program };
}

/** Changes the name, dates and hours of a running program. */
export function withProgramChange(state, id, value, stamp = Date.now()) {
  const p = state.programs[id];
  if (!p || p.completedOn || p.deleted) return state;
  return { ...state, programs: { ...state.programs, [id]: { ...p, ...value } }, dirty: touch(state, `p:${id}`, stamp) };
}

/**
 * Deletes a running program and every hour added to it. A completed program is final and stays.
 * Both are kept as markers until Firestore has removed them too (afterSaved then forgets them).
 */
export function withoutProgram(state, id, stamp = Date.now()) {
  const p = state.programs[id];
  if (!p || p.completedOn || p.deleted) return state;
  const hours = { ...state.hours };
  const dirty = { ...state.dirty, [`p:${id}`]: stamp };
  for (const e of Object.values(state.hours)) {
    if (e.program !== id || e.deleted) continue;
    hours[e.id] = { ...e, deleted: true };
    dirty[`h:${e.id}`] = stamp;
  }
  return { ...state, programs: { ...state.programs, [id]: { ...p, deleted: true } }, hours, dirty };
}

/**
 * Adds a checked entry. When it brings the hours up to the target the program is marked completed
 * on `today`. Returns { state, entry, completedNow }.
 */
export function withEntry(state, programId, value, today, now = Date.now(), rand = Math.random) {
  const p = state.programs[programId];
  const id = newId(now, rand);
  const entry = { id, program: programId, date: value.date, hours: value.hours, created: now };
  let next = { ...state, hours: { ...state.hours, [id]: entry }, dirty: touch(state, `h:${id}`, now) };
  const done = cents(sumHours(entriesOf(next, programId)));
  const completedNow = !p.completedOn && done >= cents(p.total);
  if (completedNow) {
    next = {
      ...next,
      programs: { ...next.programs, [programId]: { ...p, completedOn: today } },
      dirty: { ...next.dirty, [`p:${programId}`]: now },
    };
  }
  return { state: next, entry, completedNow };
}

/** Removes an entry of a running program (kept as a marker until Firestore has removed it too). */
export function withoutEntry(state, entryId, stamp = Date.now()) {
  const e = state.hours[entryId];
  if (!e || e.deleted) return state;
  const p = state.programs[e.program];
  if (p && p.completedOn) return state; // a completed program's hours are final
  return { ...state, hours: { ...state.hours, [entryId]: { ...e, deleted: true } }, dirty: touch(state, `h:${entryId}`, stamp) };
}

/** After Firestore saved these keys: they are no longer waiting, and removed entries and deleted programs can be forgotten. */
export function afterSaved(state, sentState, keys) {
  const dirty = { ...state.dirty };
  const hours = { ...state.hours };
  const programs = { ...state.programs };
  for (const k of keys) {
    if (state.dirty[k] !== sentState.dirty[k]) continue; // changed again since this write
    delete dirty[k];
    if (k[0] === 'h' && hours[k.slice(2)]?.deleted) delete hours[k.slice(2)];
    if (k[0] === 'p' && programs[k.slice(2)]?.deleted) delete programs[k.slice(2)];
  }
  return { ...state, programs, hours, dirty };
}

/* ---------- joining this phone's copy with Firestore's ---------- */

/**
 * Joins Firestore's copy ({ programs: [], hours: [] }) into this phone's copy.
 * Programs: Firestore's wins unless this phone has a change still waiting; a completed one always wins.
 * One deleted on another phone goes away here too, with its hours; one deleted here stays deleted.
 * Entries: every entry of either side is kept; one removed on another phone goes away here too;
 * one removed here stays removed. Then any program whose hours now reach its target is completed.
 */
export function mergeSeva(local, remote, today) {
  if (!remote) return local;
  const out = { ...local, programs: { ...local.programs }, hours: { ...local.hours }, dirty: { ...local.dirty } };
  const remoteP = new Set();
  for (const r of remote.programs) {
    remoteP.add(r.id);
    const rp = { id: r.id, name: r.name, theme: r.theme, start: r.start, total: r.total, daily: r.daily, created: r.created, completedOn: r.completedOn || null };
    const waiting = out.dirty[`p:${r.id}`];
    if (!out.programs[r.id] || !waiting || rp.completedOn) {
      out.programs[r.id] = rp;
      delete out.dirty[`p:${r.id}`];
    }
  }
  // a program Firestore no longer has, with nothing waiting here, was deleted on another phone: it goes, with its hours
  // (one never sent is still waiting, so it stays and is sent)
  for (const id of Object.keys(out.programs)) {
    if (remoteP.has(id) || out.dirty[`p:${id}`]) continue;
    delete out.programs[id];
    for (const e of Object.values(out.hours)) {
      if (e.program !== id) continue;
      delete out.hours[e.id];
      delete out.dirty[`h:${e.id}`];
    }
  }
  const remoteH = new Set();
  for (const r of remote.hours) {
    remoteH.add(r.id);
    const l = out.hours[r.id];
    if (l && l.deleted) continue; // removed here: the removal is still on its way
    if (out.programs[r.program]?.deleted) {
      // added on another phone to a program deleted here: removed with the program
      out.hours[r.id] = { id: r.id, program: r.program, date: r.date, hours: r.hours, created: r.created, deleted: true };
      out.dirty[`h:${r.id}`] = out.dirty[`p:${r.program}`];
      continue;
    }
    out.hours[r.id] = { id: r.id, program: r.program, date: r.date, hours: r.hours, created: r.created };
    delete out.dirty[`h:${r.id}`];
  }
  for (const [id, e] of Object.entries(out.hours)) {
    if (remoteH.has(id)) continue;
    if (e.deleted || !out.dirty[`h:${id}`]) {
      // removed on another phone, or a removal Firestore already has
      delete out.hours[id];
      delete out.dirty[`h:${id}`];
    }
  }
  for (const p of Object.values(out.programs)) {
    if (p.completedOn || p.deleted) continue;
    const entries = entriesOf(out, p.id);
    if (entries.length && cents(sumHours(entries)) >= cents(p.total)) {
      const last = entries.reduce((d, e) => (e.date > d ? e.date : d), entries[0].date);
      out.programs[p.id] = { ...p, completedOn: last > today ? today : last };
      out.dirty[`p:${p.id}`] = Date.now();
    }
  }
  return out;
}

/**
 * The order in which waiting changes go to Firestore: programs first (an entry needs its
 * program), then entries, then the programs that were completed (the rules close a completed
 * program, so its last entry has to be there first). A deleted program also goes last: the rules
 * look at the program to let its entries be removed. Each step is { key, open }: `open` means
 * "send this completed program without its completion for now".
 */
export function sendOrder(state) {
  const keys = Object.keys(state.dirty);
  const hourKeys = keys.filter((k) => k[0] === 'h').sort();
  const waitingFor = new Set(hourKeys.map((k) => state.hours[k.slice(2)]?.program));
  const first = [];
  const last = [];
  for (const k of keys.filter((x) => x[0] === 'p').sort()) {
    const p = state.programs[k.slice(2)];
    if (p && p.deleted) last.push({ key: k, open: false });
    else if (p && p.completedOn && waitingFor.has(p.id)) {
      first.push({ key: k, open: true });
      last.push({ key: k, open: false });
    } else first.push({ key: k, open: false });
  }
  return [...first, ...hourKeys.map((key) => ({ key, open: false })), ...last];
}
