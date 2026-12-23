/* Mansa Seva: where a person's programs and seva hours are saved.
   Like the games (src/games/gamesRepo.js), every change is kept on this phone first, so the
   module opens at once and works offline, and is then written to Firestore, so the same mobile
   number sees the same seva on any phone.
   Firestore collections (rules in /firestore.rules, section "Mansa Seva"):
     seva_program/{mobile}_{id}   one program: name, start date, target hours, daily hours, and
                                  the date it was completed (and `theme`, a fixed value the rules
                                  still ask for; see PROGRAM_THEME in logic.js)
     seva_hours/{mobile}_{id}     one entry: program, date, hours
   Hours done, hours left, the percentage and the end date are never saved: they are worked out
   from these documents (logic.js). */
import { collection, deleteDoc, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { DEMO_ACCOUNT } from '@/constants/config';
import { db } from '@/services/firebase';
import { storage } from '@/services/storage';
import { emptySeva, sendOrder } from './logic';

const KEY = 'gs2_seva';

/** The sample account keeps its seva on this phone only, like its quiz results and games. */
const isLocalOnly = (mobile) => mobile === DEMO_ACCOUNT.mobile;

function readAll() {
  try {
    return JSON.parse(storage.get(KEY) || '{}') || {};
  } catch {
    return {};
  }
}

/** This phone's saved seva for a number. */
export function loadLocal(mobile) {
  const s = readAll()[mobile] || {};
  return { ...emptySeva(), ...s, programs: s.programs || {}, hours: s.hours || {}, dirty: s.dirty || {} };
}

export function saveLocal(mobile, state) {
  const all = readAll();
  all[mobile] = state;
  storage.set(KEY, JSON.stringify(all));
}

/* ---------- writing to Firestore ---------- */

const docId = (mobile, id) => `${mobile}_${id}`;

function programDoc(mobile, p, open) {
  const d = {
    mobile,
    id: p.id,
    name: p.name,
    theme: p.theme,
    start: p.start,
    total: p.total,
    daily: p.daily,
    created: p.created,
    updatedAt: serverTimestamp(),
  };
  if (p.completedOn && !open) d.completedOn = p.completedOn;
  return d;
}

/** Sends one waiting change. Resolves to 'ok', 'retry' (offline) or 'rejected' (the rules refused it). */
async function push(mobile, state, { key, open }) {
  const id = key.slice(2);
  try {
    if (key[0] === 'p') {
      const p = state.programs[id];
      if (p && p.deleted) await deleteDoc(doc(db, 'seva_program', docId(mobile, id)));
      else if (p) await setDoc(doc(db, 'seva_program', docId(mobile, id)), programDoc(mobile, p, open));
    } else {
      const e = state.hours[id];
      if (e && e.deleted) await deleteDoc(doc(db, 'seva_hours', docId(mobile, id)));
      else if (e) {
        await setDoc(doc(db, 'seva_hours', docId(mobile, id)), {
          mobile,
          id: e.id,
          program: e.program,
          date: e.date,
          hours: e.hours,
          created: e.created,
          updatedAt: serverTimestamp(),
        });
      }
    }
    return 'ok';
  } catch (err) {
    return err && err.code === 'permission-denied' ? 'rejected' : 'retry';
  }
}

/** Changes the rules refused in this app session ("key@stamp"); tried again after a new change or next app open. */
const refused = new Set();

/**
 * Writes every waiting change, in the order logic.sendOrder gives. Returns the keys that are
 * fully saved, so the caller can clear them. The sample account's changes are never sent.
 */
export async function flush(mobile, state) {
  if (isLocalOnly(mobile)) return Object.keys(state.dirty);
  const saved = [];
  const failed = new Set(); // keys whose earlier step did not go through
  for (const step of sendOrder(state)) {
    const tag = `${mobile}:${step.key}@${state.dirty[step.key]}`;
    if (refused.has(tag) || failed.has(step.key)) continue;
    const res = await push(mobile, state, step); // eslint-disable-line no-await-in-loop
    if (res === 'ok') {
      if (!step.open) saved.push(step.key);
    } else if (res === 'rejected') {
      refused.add(tag);
      failed.add(step.key);
    } else break; // offline: the rest waits, still in order
  }
  return saved;
}

/* ---------- reading from Firestore ---------- */

/** Everything saved for this number in Firestore: { programs: [], hours: [] }; null for the sample account. */
export async function fetchRemote(mobile) {
  if (isLocalOnly(mobile)) return null;
  const [p, h] = await Promise.all([
    getDocs(query(collection(db, 'seva_program'), where('mobile', '==', mobile))),
    getDocs(query(collection(db, 'seva_hours'), where('mobile', '==', mobile))),
  ]);
  return { programs: p.docs.map((d) => d.data()), hours: h.docs.map((d) => d.data()) };
}
