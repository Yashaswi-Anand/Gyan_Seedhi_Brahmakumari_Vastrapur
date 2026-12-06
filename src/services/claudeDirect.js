/* The AI chat answered by Claude on the VPS, straight from the browser through Firestore (2026-12-06).

   No Netlify setting or server key is needed: the page writes the turn to ai_jobs/{id} (status "pending"), the VPS
   poller (poller/poller.mjs, Claude Max) answers it and writes the result back, and the page listens to that one
   document until it is done. Whether Claude is used is decided by the poller's own heartbeat (ai_workers): online in
   the last 90 s -> Claude, otherwise the chat keeps using /api/qa-chat (Gemini) as before.

   What the browser may do is fixed in firestore.rules: read ai_workers, create a pending ai_jobs document of exactly
   this shape, and read one job by its id (no listing, no changing). The id is 32 random hex characters. */
import { Bytes, collection, doc, getDocs, onSnapshot, serverTimestamp, setDoc } from 'firebase/firestore';
import { db } from './firebase';

const FRESH_MS = 90 * 1000; // the poller writes its heartbeat every 20 s
const WAIT_MS = 5 * 60 * 1000; // a turn not answered in 5 minutes is given up
const MAX_BYTES = 900 * 1000; // Firestore documents stop at 1 MiB

let lastCheck = { at: 0, online: false };
let skipUntil = 0; // after Claude failed, use the server route (Gemini) for a while

/** Claude failed to answer: stop sending turns to it for 10 minutes (the chat falls back to Gemini). */
export function claudeFailed() {
  skipUntil = Date.now() + 10 * 60 * 1000;
}

/** Is a VPS poller online? (asked at most every 15 s) */
export async function claudeOnline() {
  if (Date.now() < skipUntil) return false;
  if (Date.now() - lastCheck.at < 15 * 1000) return lastCheck.online;
  let online = false;
  try {
    const snap = await getDocs(collection(db, 'ai_workers'));
    const now = Date.now();
    online = snap.docs.some((d) => {
      const t = d.get('lastSeen');
      return t && typeof t.toMillis === 'function' && now - t.toMillis() < FRESH_MS;
    });
  } catch {
    online = false; // rules not published yet, or no connection: use the server route
  }
  lastCheck = { at: Date.now(), online };
  return online;
}

async function gzip(text) {
  const cs = new CompressionStream('gzip');
  const writer = cs.writable.getWriter();
  writer.write(new TextEncoder().encode(text));
  writer.close();
  return new Uint8Array(await new Response(cs.readable).arrayBuffer());
}

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

const fail = (code, message) => Object.assign(new Error(message || code), { code });

/**
 * One assistant turn from Claude on the VPS. Resolves like the server's answer: { content, stop_reason }.
 * onQueued(true) while the poller has not picked the turn up yet.
 */
export async function askClaude(messages, today, onQueued = () => {}) {
  const gz = await gzip(JSON.stringify(messages));
  if (gz.length > MAX_BYTES) throw fail('too_large', 'The chat is too long. Start a new chat.');
  const ref = doc(db, 'ai_jobs', randomId());
  await setDoc(ref, { status: 'pending', created: serverTimestamp(), today, messagesGz: Bytes.fromUint8Array(gz) });
  lastCheck.at = 0; // look at the heartbeat again next time
  return new Promise((resolve, reject) => {
    let done = false;
    const finish = (fn, value) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      unsubscribe();
      onQueued(false);
      fn(value);
    };
    const timer = setTimeout(() => finish(reject, fail('ai_timeout', 'timeout')), WAIT_MS);
    const unsubscribe = onSnapshot(
      ref,
      (snap) => {
        const d = snap.data();
        if (!d) return;
        onQueued(d.status === 'pending');
        if (d.status === 'done') {
          let r = {};
          try {
            r = JSON.parse(d.resultJson || '{}');
          } catch {
            /* a broken answer is reported below */
          }
          if (!Array.isArray(r.content) || !r.content.length) return finish(reject, fail('ai_failed', 'Claude could not answer.'));
          finish(resolve, { content: r.content, stop_reason: r.stop_reason || 'end_turn' });
        } else if (d.status === 'error') {
          finish(reject, fail(d.errorCode || 'ai_failed', d.errorMessage || 'Claude could not answer.'));
        }
      },
      () => finish(reject, fail('offline', 'offline')),
    );
  });
}
