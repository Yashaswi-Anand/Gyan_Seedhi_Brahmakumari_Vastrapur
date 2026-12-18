/* The daily question job: adds the quiz two days ahead with no one involved
   (the run on 18 Dec adds 20 Dec, so a failed day still has a whole day to be fixed).

   1. Picks the date: the day after tomorrow in India time (or a given date).
   2. Does nothing if that date already has questions (added by hand, or by an earlier run).
   3. Fetches that day's Hindi murli from madhubanmurli.org.
   4. Gemini writes 5 murli questions in Hindi, English and Gujarati:
        1 "खाली जगह भरें", 3 "सही उत्तर चुनें", 1 "सही या गलत".
   5. Checks them in code (shape, the quoted murli line really is in the murli, the answer is in that line,
      no question gives away another's answer), then a second Gemini pass answers them from the murli
      alone and must agree with every answer. Up to 3 tries.
   6. Saves them as published, and copies the newest earlier day's chart questions to the date.

   Runs on Netlify every hour from 9 AM to 5 PM India time (netlify/functions/daily-questions-*.mjs).
   It runs there, not on GitHub, because madhubanmurli.org (behind Cloudflare) refuses GitHub's servers.
   By hand: node scripts/daily-questions.mjs (see that file). */
import { getApp, getApps, initializeApp } from 'firebase/app';
import { addDoc, collection, getDocs, getFirestore, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore/lite';
import { BK_LANGUAGE_RULES, generateContent, partsOf } from './gemini.js';
import { fetchMurli } from './murli.js';
import { firebaseConfig } from '../src/services/firebaseConfig.js';

const TRIES = 3;
// The daily job's own Gemini model, separate from the website's GEMINI_MODEL: gemini-4-hydrogen is often
// overloaded ("high demand"), this one answered when it was not. If it is down or out of quota, the other
// models the key can use are tried automatically (server/gemini.js). Change with DAILY_QUESTIONS_MODEL.
const MODEL = () => (process.env.DAILY_QUESTIONS_MODEL || 'gemini-3.8-flash').trim();
export const LAST_TRY_HOUR = 17; // India time: the 5 PM run is the day's last try
const BLANK = '______';
const LANGS = ['hi', 'en', 'gu'];
export const KINDS = ['fill', 'mcq', 'mcq', 'mcq', 'tf'];
const TAGS = { fill: 'खाली जगह भरें', mcq: 'सही उत्तर चुनें', tf: 'सही या गलत' };
export const TF = { hi: ['हाँ, सही है', 'नहीं, गलत है'], en: ['Yes, it is true', 'No, it is false'], gu: ['હા, સાચું છે', 'ના, ખોટું છે'] };

/* ---------- dates (India time) ---------- */

const IST_MS = 5.5 * 3600 * 1000;
const istNow = () => new Date(Date.now() + IST_MS); // read with getUTC*
export const istHour = () => istNow().getUTCHours();
export const DAYS_AHEAD = 2; // today 18 Dec -> adds 20 Dec
export function istTargetDate(daysAhead = DAYS_AHEAD) {
  const d = istNow();
  d.setUTCDate(d.getUTCDate() + daysAhead);
  return d.toISOString().slice(0, 10);
}

/* ---------- the Gemini prompt ---------- */

const version = (withOpts) => ({
  type: 'OBJECT',
  properties: {
    q: { type: 'STRING' },
    ...(withOpts ? { opts: { type: 'ARRAY', items: { type: 'STRING' } } } : {}),
    exp: { type: 'STRING' },
  },
  required: withOpts ? ['q', 'opts', 'exp'] : ['q', 'exp'],
});

const SCHEMA = {
  type: 'OBJECT',
  properties: {
    questions: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          kind: { type: 'STRING', format: 'enum', enum: ['fill', 'mcq', 'tf'] },
          quote: { type: 'STRING' },
          ans: { type: 'INTEGER' },
          hi: version(true),
          en: version(true),
          gu: version(true),
        },
        required: ['kind', 'quote', 'ans', 'hi', 'en', 'gu'],
      },
    },
  },
  required: ['questions'],
};

function writePrompt(murli, problems) {
  return `You write the daily quiz of a Brahma Kumaris centre from today's murli (below, in Hindi).
Write exactly 5 questions, in this order:
1. kind "fill": a fill-in-the-blank. Take one exact sentence from the murli and replace ONE important word or short phrase with ${BLANK}. 4 options, one correct (the removed words, exactly as in the murli).
2-4. kind "mcq": three multiple-choice questions, each with 4 options and one correct answer.
5. kind "tf": a true/false statement in quotes, followed by "क्या यह बात सही है?" (English: "Is this true?", Gujarati: "શું આ વાત સાચી છે?"). "ans" 0 = the statement is true, 1 = it is false. A false statement changes one detail of a murli line. No options for this one ("opts": []); its "exp" starts with "हाँ, यह सही है।" or "नहीं, यह गलत है।" (and the same in English and Gujarati).

Make them very hard, tricky and attentive: test exact details a careless reader misses (who said it, which word, which number, what is NOT said). Wrong options must look right. Spread the questions over different parts of the murli: the main murli, the question-answer, the essence for dharna, the vardan, the slogan and the avyakt signals. No question may contain or hint at another question's answer.
Every detail in a question must come from its own quoted sentence: never join two separate murli sentences into one claim. The correct option must not stand out (for example by being much longer or more detailed than the others).

For every question:
- "quote": the exact murli sentence (copied character for character from the Hindi text) the question is based on. The correct answer must be in this sentence (for "tf" the true version of the statement).
- "hi": the question in Hindi, written like a Brahma Kumaris teacher. "exp": why the answer is right, quoting the murli ("मुरली: ..." / "वरदान: ..." / "प्रश्न-उत्तर: ..." / "धारणा: ...").
- "en" and "gu": the same question, options and explanation in English and Gujarati, options in the same order.
- "ans": index of the correct option (0-3), or 0/1 for "tf".
${BK_LANGUAGE_RULES}
${problems.length ? `\nThe last try had these problems. Fix them:\n- ${problems.join('\n- ')}\n` : ''}
Murli:
${murli}`;
}

function checkPrompt(murli, questions) {
  const list = questions
    .map((q, i) => `${i + 1}. ${q.hi.q}\n${q.hi.opts.map((o, k) => `   ${k}) ${o}`).join('\n')}`)
    .join('\n');
  return `Answer these 5 quiz questions using ONLY the murli below. Read it carefully: the questions are tricky.
Reply with the index of the correct option for each question, in order.

Questions:
${list}

Murli:
${murli}`;
}

const ANSWER_SCHEMA = {
  type: 'OBJECT',
  properties: { answers: { type: 'ARRAY', items: { type: 'INTEGER' } } },
  required: ['answers'],
};

async function askJson(apiKey, prompt, schema, temperature) {
  const data = await generateContent(apiKey, {
    contents: [{ role: 'user', parts: [{ text: prompt }] }],
    generationConfig: { responseMimeType: 'application/json', responseSchema: schema, temperature },
  }, { model: MODEL() });
  if (data.modelUsed !== MODEL()) console.log(`(answered by ${data.modelUsed})`);
  const text = partsOf(data)
    .filter((p) => !p.thought)
    .map((p) => p.text || '')
    .join('');
  return JSON.parse(text);
}

/* ---------- checks ---------- */

/** Murli text with spaces, punctuation and quote marks removed, for "is this line really in the murli". */
export const squash = (s) => String(s || '').normalize('NFC').replace(/[\s\p{P}\p{S}]/gu, '');

/** Same option order in all 3 languages, shuffled; `ans` follows the correct option. */
function shuffle(q) {
  const n = q.hi.opts.length;
  const order = [...Array(n).keys()];
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const out = { ...q, ans: order.indexOf(q.ans) };
  for (const l of LANGS) out[l] = { ...q[l], opts: order.map((k) => q[l].opts[k]) };
  return out;
}

/**
 * Cleans Gemini's questions and returns { questions, problems }. `problems` lists everything wrong
 * (empty when they can be saved). Options of "fill" and "mcq" come back shuffled; "tf" gets the fixed options.
 */
export function checkQuestions(raw, murli) {
  const problems = [];
  const list = Array.isArray(raw?.questions) ? raw.questions : [];
  if (list.length !== 5) return { questions: [], problems: [`expected 5 questions, got ${list.length}`] };
  const text = squash(murli);
  const questions = list.map((q, i) => {
    const n = i + 1;
    const kind = KINDS[i];
    if (q.kind !== kind) problems.push(`question ${n} must be kind "${kind}", got "${q.kind}"`);
    const out = { kind, tag: TAGS[kind], quote: String(q.quote || '').trim(), ans: q.ans };
    for (const l of LANGS) {
      const v = q[l] || {};
      out[l] = { q: String(v.q || '').trim().replace(/_{3,}/g, BLANK), exp: String(v.exp || '').trim() };
      if (!out[l].q) problems.push(`question ${n}: "${l}" question is empty`);
      if (!out[l].exp) problems.push(`question ${n}: "${l}" explanation is empty`);
      if (out[l].q.length > 1000 || out[l].exp.length > 1000) problems.push(`question ${n}: "${l}" text is too long`);
      if (kind === 'tf') {
        out[l].opts = TF[l];
      } else {
        out[l].opts = (Array.isArray(v.opts) ? v.opts : []).map((o) => String(o || '').trim());
        if (out[l].opts.length !== 4 || out[l].opts.some((o) => !o)) problems.push(`question ${n}: "${l}" needs 4 options`);
      }
      if (kind === 'fill' && !out[l].q.includes(BLANK)) problems.push(`question ${n}: "${l}" has no blank ${BLANK}`);
    }
    const maxAns = kind === 'tf' ? 1 : 3;
    if (!Number.isInteger(out.ans) || out.ans < 0 || out.ans > maxAns) problems.push(`question ${n}: "ans" must be 0-${maxAns}`);
    if (kind !== 'tf' && new Set(out.hi.opts.map(squash)).size !== out.hi.opts.length) {
      problems.push(`question ${n}: two options are the same`);
    }
    // the quoted line must really be in the murli, and hold the answer
    const quote = squash(out.quote);
    if (quote.length < 12 || !text.includes(quote)) problems.push(`question ${n}: its "quote" is not an exact sentence of the murli`);
    else if (kind === 'fill' && Number.isInteger(out.ans) && !quote.includes(squash(out.hi.opts[out.ans]))) {
      problems.push(`question ${n}: the correct option is not in its quoted murli line`);
    }
    return out;
  });
  // the fill-in answer must not show up in another question's text or correct option
  const fill = questions[0];
  const fillAns = Number.isInteger(fill.ans) ? squash(fill.hi.opts?.[fill.ans]) : '';
  if (fillAns.length >= 2) {
    questions.slice(1).forEach((q, k) => {
      const correct = q.kind === 'tf' ? '' : q.hi.opts?.[q.ans];
      if (squash(q.hi.q).includes(fillAns) || squash(correct).includes(fillAns)) {
        problems.push(`question ${k + 2} gives away the answer of question 1 ("${fill.hi.opts[fill.ans]}")`);
      }
    });
  }
  return { questions: problems.length ? questions : questions.map((q) => (q.kind === 'tf' ? q : shuffle(q))), problems };
}

/* ---------- Gemini: write, then check by answering again ---------- */

// Gemini overloaded ("high demand") is usually over in minutes: wait this long before the next try
const BUSY_WAIT_MIN = [3, 6];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// `deadline` (a time in ms): no new try is started after it, so a run fits Netlify's 15 minutes
export async function makeQuestions(apiKey, murli, log = console.log, ask = askJson, wait = sleep, deadline = Infinity) {
  let problems = [];
  let busy = false;
  for (let t = 1; t <= TRIES; t++) {
    const pause = busy && t > 1 ? (BUSY_WAIT_MIN[t - 2] ?? 6) * 60000 : 0;
    if (t > 1 && Date.now() + pause > deadline) {
      log(`no time left for try ${t} in this run`);
      break;
    }
    if (busy && t > 1) {
      const min = BUSY_WAIT_MIN[t - 2] ?? 6;
      log(`Gemini was busy: waiting ${min} minutes before try ${t}`);
      await wait(min * 60000);
    }
    busy = false;
    // a Gemini call that fails (busy, timeout): note it and try again later
    const call = async (...a) => {
      try {
        return await ask(apiKey, ...a);
      } catch (err) {
        if (err.code === 'no_key') throw new Error('the Gemini API key is missing or not valid');
        busy = true;
        problems = [`Gemini could not answer (${err.code || err.message})`];
        log(`try ${t}: ${problems[0]}`);
        return null;
      }
    };
    const raw = await call(writePrompt(murli, problems), SCHEMA, 0.8);
    if (!raw) continue;
    const checked = checkQuestions(raw, murli);
    if (checked.problems.length) {
      problems = checked.problems;
      log(`try ${t}: ${problems.length} problem(s): ${problems.join('; ')}`);
      continue;
    }
    // a second, separate pass answers the questions from the murli alone
    const check = await call(checkPrompt(murli, checked.questions), ANSWER_SCHEMA, 0);
    if (!check) continue;
    const { answers = [] } = check;
    const wrong = checked.questions.map((q, i) => (answers[i] === q.ans ? null : i + 1)).filter(Boolean);
    if (wrong.length) {
      problems = wrong.map((n) => `question ${n}: a careful reader of the murli chose a different answer; make the correct answer clearly right and the others clearly wrong by the murli`);
      log(`try ${t}: answer check disagreed on question(s) ${wrong.join(', ')}`);
      continue;
    }
    log(`try ${t}: 5 questions passed every check`);
    return checked.questions;
  }
  throw Object.assign(new Error(`no good questions in this run: ${problems.join('; ')}`), { retry: true });
}

/* ---------- Firestore ---------- */

async function save(db, date, questions) {
  const col = collection(db, 'questions');
  const base = Date.now();
  let n = 0;
  for (const [i, m] of questions.entries()) {
    await addDoc(col, {
      date,
      category: 'murli',
      tag: m.tag,
      ans: m.ans,
      ...m.hi,
      i18n: { hi: m.hi, en: m.en, gu: m.gu },
      published: true,
      order: base + i,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    n++;
  }
  // chart: the newest earlier day's published chart questions, same order and translations
  const recent = await getDocs(query(col, where('date', '<', date), orderBy('date', 'desc'), limit(200)));
  const charts = recent.docs.map((d) => d.data()).filter((q) => q.category === 'chart' && q.published !== false);
  const from = charts[0]?.date;
  const src = charts.filter((q) => q.date === from).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  for (const [i, c] of src.entries()) {
    const doc = { date, category: 'chart', q: c.q, published: true, order: base + 100 + i, createdAt: serverTimestamp(), updatedAt: serverTimestamp() };
    for (const k of ['title', 'i18n', 'tag', 'max']) if (c[k] != null) doc[k] = c[k];
    await addDoc(col, doc);
    n++;
  }
  return { n, charts: src.length, from };
}

/* ---------- run ---------- */

const db = () => getFirestore(getApps().length ? getApp() : initializeApp(firebaseConfig));
const countFor = async (date) => (await getDocs(query(collection(db(), 'questions'), where('date', '==', date)))).size;

/**
 * Adds one day's quiz. Returns { ok, message, questions? }: ok is false only for a failure (the caller
 * decides whether that is final). `deadline` limits the Gemini tries (see makeQuestions).
 */
export async function runDailyQuestions({ apiKey, date = istTargetDate(), dryRun = false, log = console.log, deadline = Infinity }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return { ok: false, message: 'bad date (use YYYY-MM-DD)' };
  const existing = await countFor(date);
  if (existing) return { ok: true, message: `${date} already has ${existing} questions: nothing to do.` };
  if (!apiKey) return { ok: false, message: 'the Gemini API key is not set' };

  let murli;
  try {
    murli = (await fetchMurli(date, 'hi')).text;
  } catch (err) {
    return { ok: false, message: err.code === 'not_found' ? 'the murli is not on madhubanmurli.org yet' : `could not fetch the murli (${err.code})` };
  }
  log(`${date}: murli fetched (${murli.length} characters); Gemini model ${MODEL()}`);

  let questions;
  try {
    questions = await makeQuestions(apiKey, murli, log, askJson, sleep, deadline);
  } catch (err) {
    return { ok: false, message: err.message };
  }
  questions.forEach((q, i) => log(`${i + 1}. [${q.tag}] ${q.hi.q.slice(0, 70)} → ${q.hi.opts[q.ans].slice(0, 50)}`));
  if (dryRun) return { ok: true, message: 'dry run: nothing saved.', questions };

  // another run may have saved the day while Gemini was writing
  if (await countFor(date)) return { ok: true, message: `${date} got questions meanwhile: nothing saved.` };
  const { n, charts, from } = await save(db(), date, questions);
  const found = await countFor(date);
  if (found !== n) return { ok: false, message: `saved ${n} questions but found ${found}` };
  return { ok: true, message: `${date}: saved 5 murli questions and ${charts} chart questions (copied from ${from}).` };
}
