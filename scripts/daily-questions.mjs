/* Adds the next day's quiz with no one involved (run by .github/workflows/daily-questions.yml).

   1. Picks the date: tomorrow in India time (or --date YYYY-MM-DD).
   2. Does nothing if that date already has questions (added by hand, or by an earlier run).
   3. Fetches that day's Hindi murli from madhubanmurli.org.
   4. Gemini writes 5 murli questions in Hindi, English and Gujarati:
        1 "खाली जगह भरें", 3 "सही उत्तर चुनें", 1 "सही या गलत".
   5. Checks them in code (shape, the quoted murli line really is in the murli, the answer is in that line,
      no question gives away another's answer), then a second Gemini pass answers them from the murli
      alone and must agree with every answer. Up to 3 tries.
   6. Saves them as published, and copies the newest earlier day's chart questions to the date.

   Usage: node scripts/daily-questions.mjs [--date YYYY-MM-DD] [--dry-run] [--strict]
     --dry-run  write nothing, print the questions
     --strict   a failure always fails the run (manual runs). Otherwise a failure before 5 PM India time
                only warns, so the next hourly run tries again; from 5 PM it fails the run (GitHub emails).
   Env: GEMINI_API_KEY (required), GEMINI_MODEL (optional). */
import { pathToFileURL } from 'node:url';
import { initializeApp } from 'firebase/app';
import { addDoc, collection, getDocs, getFirestore, limit, orderBy, query, serverTimestamp, where } from 'firebase/firestore';
import { BK_LANGUAGE_RULES, generateContent, partsOf } from '../server/gemini.js';
import { fetchMurli } from '../server/murli.js';
import { firebaseConfig } from '../src/services/firebaseConfig.js';

const TRIES = 3;
const LAST_TRY_HOUR = 17; // India time: from 5 PM a failure fails the run
const BLANK = '______';
const LANGS = ['hi', 'en', 'gu'];
export const KINDS = ['fill', 'mcq', 'mcq', 'mcq', 'tf'];
const TAGS = { fill: 'खाली जगह भरें', mcq: 'सही उत्तर चुनें', tf: 'सही या गलत' };
export const TF = { hi: ['हाँ, सही है', 'नहीं, गलत है'], en: ['Yes, it is true', 'No, it is false'], gu: ['હા, સાચું છે', 'ના, ખોટું છે'] };

/* ---------- dates (India time) ---------- */

const IST_MS = 5.5 * 3600 * 1000;
const istNow = () => new Date(Date.now() + IST_MS); // read with getUTC*
export const istHour = () => istNow().getUTCHours();
export function istTomorrow() {
  const d = istNow();
  d.setUTCDate(d.getUTCDate() + 1);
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
  });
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

export async function makeQuestions(apiKey, murli, log = console.log, ask = askJson) {
  let problems = [];
  for (let t = 1; t <= TRIES; t++) {
    let raw;
    try {
      raw = await ask(apiKey, writePrompt(murli, problems), SCHEMA, 0.8);
    } catch (err) {
      if (err.code === 'no_key') throw new Error('the Gemini API key is missing or not valid');
      problems = [`the answer could not be read (${err.code || err.message})`];
      log(`try ${t}: ${problems[0]}`);
      continue;
    }
    const checked = checkQuestions(raw, murli);
    if (checked.problems.length) {
      problems = checked.problems;
      log(`try ${t}: ${problems.length} problem(s): ${problems.join('; ')}`);
      continue;
    }
    // a second, separate pass answers the questions from the murli alone
    const { answers = [] } = await ask(apiKey, checkPrompt(murli, checked.questions), ANSWER_SCHEMA, 0);
    const wrong = checked.questions.map((q, i) => (answers[i] === q.ans ? null : i + 1)).filter(Boolean);
    if (wrong.length) {
      problems = wrong.map((n) => `question ${n}: a careful reader of the murli chose a different answer; make the correct answer clearly right and the others clearly wrong by the murli`);
      log(`try ${t}: answer check disagreed on question(s) ${wrong.join(', ')}`);
      continue;
    }
    log(`try ${t}: 5 questions passed every check`);
    return checked.questions;
  }
  throw Object.assign(new Error(`no good questions after ${TRIES} tries: ${problems.join('; ')}`), { retry: true });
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

function args(argv) {
  const out = { date: null, dryRun: false, strict: false };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--date') out.date = argv[++i];
    else if (argv[i] === '--dry-run') out.dryRun = true;
    else if (argv[i] === '--strict') out.strict = true;
  }
  return out;
}

async function main() {
  const opt = args(process.argv.slice(2));
  const date = opt.date || istTomorrow();
  const finalTry = opt.strict || istHour() >= LAST_TRY_HOUR;
  // a failure: warn and let the next hourly run try again, or (last try / manual run) fail the run
  const fail = (msg) => {
    console.log(`${finalTry ? '::error::' : '::warning::'}${date}: ${msg}`);
    process.exit(finalTry ? 1 : 0);
  };
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) fail('bad --date (use YYYY-MM-DD)');
  const db = getFirestore(initializeApp(firebaseConfig));
  const existing = await getDocs(query(collection(db, 'questions'), where('date', '==', date)));
  if (!existing.empty) {
    console.log(`${date} already has ${existing.size} questions: nothing to do.`);
    process.exit(0);
  }

  const apiKey = (process.env.GEMINI_API_KEY || '').trim();
  if (!apiKey) fail('GEMINI_API_KEY is not set (GitHub: Settings -> Secrets and variables -> Actions)');

  let murli;
  try {
    murli = (await fetchMurli(date, 'hi')).text;
  } catch (err) {
    fail(err.code === 'not_found' ? 'the murli is not on madhubanmurli.org yet' : `could not fetch the murli (${err.code})`);
  }
  console.log(`${date}: murli fetched (${murli.length} characters)`);

  let questions;
  try {
    questions = await makeQuestions(apiKey, murli);
  } catch (err) {
    fail(err.message);
  }
  questions.forEach((q, i) => {
    const right = q.hi.opts[q.ans];
    console.log(`${i + 1}. [${q.tag}] ${q.hi.q.slice(0, 70)} → ${right.slice(0, 50)}`);
  });
  if (opt.dryRun) {
    console.log('dry run: nothing saved.');
    if (process.env.SHOW_ALL) console.log(JSON.stringify(questions, null, 2));
    process.exit(0);
  }

  // another run may have saved the day while Gemini was writing
  const again = await getDocs(query(collection(db, 'questions'), where('date', '==', date)));
  if (!again.empty) {
    console.log(`${date} got questions meanwhile: nothing saved.`);
    process.exit(0);
  }
  const { n, charts, from } = await save(db, date, questions);
  const check = await getDocs(query(collection(db, 'questions'), where('date', '==', date)));
  if (check.size !== n) fail(`saved ${n} questions but found ${check.size}`);
  console.log(`${date}: saved 5 murli questions and ${charts} chart questions (copied from ${from}).`);
  process.exit(0);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.log(`::error::${err.stack || err.message}`);
    process.exit(1);
  });
}
