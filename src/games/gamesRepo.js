/* Murli Games: where a player's games are saved.
   Every change is kept on this phone first (so the games work offline and open instantly) and
   then written to Firestore, so the same mobile number sees the same games on any phone.
   Firestore collections (rules in /firestore.rules, section "Murli Games"):
     game_wordle/{mobile}_{date}_{mode}  one Wordle word of the day: guesses + status
     game_cw/{mobile}_{level}            one crossword level: grid, reveals, first completion date
     game_profile/{mobile}               clue language (e = English, h = Hinglish)
   Streaks are never saved; they are worked out from these documents (logic.js). */
import { collection, doc, getDocs, query, serverTimestamp, setDoc, where } from 'firebase/firestore';
import { DEMO_ACCOUNT } from '@/constants/config';
import { db } from '@/services/firebase';
import { storage } from '@/services/storage';

const KEY = 'gs2_games';

/** Firestore document ids. */
export const wordleId = (mobile, date, mode) => `${mobile}_${date}_${mode}`;
export const cwId = (mobile, level) => `${mobile}_${level}`;

/** The sample account plays on this phone only, like its quiz results. */
const isLocalOnly = (mobile) => mobile === DEMO_ACCOUNT.mobile;

function readAll() {
  try {
    return JSON.parse(storage.get(KEY) || '{}') || {};
  } catch {
    return {};
  }
}

/** This phone's saved games for a number: { wordle: {id: play}, cw: {level: progress}, clueLang, dirty }. */
export function loadLocal(mobile) {
  const g = readAll()[mobile] || {};
  return { wordle: g.wordle || {}, cw: g.cw || {}, clueLang: g.clueLang === 'h' ? 'h' : 'e', dirty: g.dirty || {} };
}

export function saveLocal(mobile, games) {
  const all = readAll();
  all[mobile] = games;
  storage.set(KEY, JSON.stringify(all));
}

/* ---------- writing to Firestore ---------- */

function wordleDoc(mobile, p) {
  const d = { mobile, date: p.date, mode: p.mode, guesses: p.guesses, status: p.status, updatedAt: serverTimestamp() };
  if (p.status !== 'in_progress') d.finishedAt = serverTimestamp();
  return d;
}

function cwDoc(mobile, p) {
  const d = { mobile, level: p.level, grid: p.grid, reveals: p.reveals || 0, updatedAt: serverTimestamp() };
  if (p.completedOn) {
    d.completedOn = p.completedOn;
    d.completedAt = serverTimestamp();
  }
  return d;
}

/**
 * Sends one saved item to Firestore. Resolves to 'ok', 'retry' (offline: keep it for later)
 * or 'rejected' (the rules refused it, e.g. the day changed or the level was finished on another phone).
 */
async function push(mobile, games, dirtyKey) {
  const [kind, id] = [dirtyKey[0], dirtyKey.slice(2)];
  try {
    if (kind === 'w') {
      const p = games.wordle[id];
      if (!p) return 'ok';
      await setDoc(doc(db, 'game_wordle', wordleId(mobile, p.date, p.mode)), wordleDoc(mobile, p));
    } else if (kind === 'c') {
      const p = games.cw[id];
      if (!p) return 'ok';
      await setDoc(doc(db, 'game_cw', cwId(mobile, p.level)), cwDoc(mobile, p));
    } else {
      await setDoc(doc(db, 'game_profile', mobile), { mobile, clueLang: games.clueLang, updatedAt: serverTimestamp() });
    }
    return 'ok';
  } catch (e) {
    return e && e.code === 'permission-denied' ? 'rejected' : 'retry';
  }
}

/** Changes the rules refused in this app session ("key@stamp"); tried again after a new change or next app open. */
const refused = new Set();

/** Order of writing: profile, Wordle, then crossword levels in order (level N+1 needs level N completed). */
const rank = (k) => (k === 'p' ? [0, 0] : k[0] === 'w' ? [1, 0] : [2, Number(k.slice(2))]);
const byRank = (a, b) => {
  const [x, y] = [rank(a), rank(b)];
  return x[0] - y[0] || x[1] - y[1];
};

/**
 * Writes every item marked dirty, one after another. Returns the keys that were saved, so the
 * caller can clear them. Items for the sample account are never sent (they stay on this phone).
 */
export async function flush(mobile, games) {
  const keys = Object.keys(games.dirty).sort(byRank);
  if (isLocalOnly(mobile)) return keys;
  const saved = [];
  for (const k of keys) {
    const tag = `${mobile}:${k}@${games.dirty[k]}`;
    if (refused.has(tag)) continue;
    const res = await push(mobile, games, k); // eslint-disable-line no-await-in-loop
    if (res === 'ok') saved.push(k);
    else if (res === 'rejected') refused.add(tag);
    else break; // offline: try the rest later, still in order
  }
  return saved;
}

/* ---------- reading from Firestore ---------- */

const millis = (t) => (t && typeof t.toMillis === 'function' ? t.toMillis() : 0);

/** Everything saved for this number in Firestore: { wordle: [], cw: [], clueLang|null }. */
export async function fetchRemote(mobile) {
  if (isLocalOnly(mobile)) return null;
  const [w, c, p] = await Promise.all([
    getDocs(query(collection(db, 'game_wordle'), where('mobile', '==', mobile))),
    getDocs(query(collection(db, 'game_cw'), where('mobile', '==', mobile))),
    getDocs(query(collection(db, 'game_profile'), where('mobile', '==', mobile))),
  ]);
  return {
    wordle: w.docs.map((d) => d.data()),
    cw: c.docs.map((d) => ({ ...d.data(), updated: millis(d.data().updatedAt) })),
    clueLang: p.docs.length ? p.docs[0].data().clueLang : null,
  };
}
