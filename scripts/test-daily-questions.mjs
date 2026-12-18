/* Offline tests for server/dailyQuestions.js: the checks and the try / answer-check loop,
   with a stand-in for Gemini (nothing is sent anywhere, nothing is saved).
   Run: node scripts/test-daily-questions.mjs */
import { checkQuestions, istTargetDate, makeQuestions, TF } from '../server/dailyQuestions.js';

const MURLI = `ओम् शान्ति। शिवबाबा बैठ करके अपने बच्चों को, शालिग्रामों को समझाते हैं।
पवित्र बनना और बनाना - सबसे शुभ कार्य है। नारद और मीरा भक्ति में तीखे गाये जाते हैं।
भल साक्षात्कार होते हैं परन्तु सीढ़ी उतरनी होती है ना। फायदा अल्पकाल के लिए होता है।
पहला विकार है ही देह-अभिमान का। यह तुम्हारा बड़ा दुश्मन है।
शूद्र बुद्धि को समर्पण करना अर्थात् देना ही दिव्य बुद्धि लेना है।`;

const v = (q, opts) => ({ q, opts, exp: 'मुरली: ...' });
const all = (q, opts) => ({ hi: v(q, opts), en: v(q, opts), gu: v(q, opts) });

function sample() {
  return {
    questions: [
      {
        kind: 'fill',
        quote: 'शिवबाबा बैठ करके अपने बच्चों को, शालिग्रामों को समझाते हैं।',
        ans: 1,
        ...all('शिवबाबा बैठ करके अपने बच्चों को, ______ को समझाते हैं।', ['आत्माओं', 'शालिग्रामों', 'सिकीलधों', 'ब्राह्मणों']),
      },
      {
        kind: 'mcq',
        quote: 'पवित्र बनना और बनाना - सबसे शुभ कार्य है।',
        ans: 2,
        ...all('सबसे शुभ कार्य कौन-सा है?', ['ज्ञान सुनाना', 'याद करना', 'पवित्र बनना और बनाना', 'सेवा करना']),
      },
      {
        kind: 'mcq',
        quote: 'भल साक्षात्कार होते हैं परन्तु सीढ़ी उतरनी होती है ना।',
        ans: 0,
        ...all('साक्षात्कार के बारे में मुरली क्या कहती है?', ['सीढ़ी उतरनी होती है', 'मुक्ति मिलती है', 'आत्मा पावन बनती है', 'कुछ नहीं कहती']),
      },
      {
        kind: 'mcq',
        quote: 'पहला विकार है ही देह-अभिमान का।',
        ans: 3,
        ...all('पहला विकार कौन-सा है?', ['काम', 'क्रोध', 'लोभ', 'देह-अभिमान']),
      },
      {
        kind: 'tf',
        quote: 'शूद्र बुद्धि को समर्पण करना अर्थात् देना ही दिव्य बुद्धि लेना है।',
        ans: 0,
        ...all('"शूद्र बुद्धि को समर्पण करना अर्थात् देना ही दिव्य बुद्धि लेना है।" क्या यह बात सही है?', []),
      },
    ],
  };
}

let pass = 0;
let failCount = 0;
function ok(cond, name) {
  if (cond) pass++;
  else {
    failCount++;
    console.log('FAIL', name);
  }
}

// 1. a good set passes; options are shuffled the same way in every language and the answer follows
{
  const raw = sample();
  const right = raw.questions.map((q) => q.hi.opts[q.ans]);
  const { questions, problems } = checkQuestions(raw, MURLI);
  ok(problems.length === 0, `good set has no problems (${problems.join('; ')})`);
  ok(questions.every((q, i) => i === 4 || q.hi.opts[q.ans] === right[i]), 'answer follows the shuffled options');
  ok(questions.slice(0, 4).every((q) => q.en.opts[q.ans] === q.hi.opts[q.ans] && q.gu.opts[q.ans] === q.hi.opts[q.ans]), 'same order in all languages');
  ok(questions[4].hi.opts === TF.hi && questions[4].en.opts === TF.en, 'true/false gets the fixed options');
  ok(questions.map((q) => q.tag).join() === 'खाली जगह भरें,सही उत्तर चुनें,सही उत्तर चुनें,सही उत्तर चुनें,सही या गलत', 'tags in order');
}

// 2. a quote that is not in the murli is caught
{
  const raw = sample();
  raw.questions[2].quote = 'साक्षात्कार से सदा के लिए मुक्ति मिल जाती है।';
  ok(checkQuestions(raw, MURLI).problems.some((p) => p.includes('question 3') && p.includes('quote')), 'made-up quote');
}

// 3. the fill-in answer must be in its quoted line
{
  const raw = sample();
  raw.questions[0].ans = 0; // "आत्माओं" is not in the line
  ok(checkQuestions(raw, MURLI).problems.some((p) => p.includes('question 1') && p.includes('correct option')), 'fill answer not in its line');
}

// 4. another question giving away the fill-in answer is caught
{
  const raw = sample();
  raw.questions[1].hi.q = 'शालिग्रामों को समझाने वाला सबसे शुभ कार्य कौन-सा है?';
  ok(checkQuestions(raw, MURLI).problems.some((p) => p.includes('gives away')), 'give-away');
}

// 5. wrong order of kinds, wrong count, missing blank, too few options, same options, answer out of range
{
  const raw = sample();
  [raw.questions[0], raw.questions[4]] = [raw.questions[4], raw.questions[0]];
  ok(checkQuestions(raw, MURLI).problems.some((p) => p.includes('kind')), 'kinds out of order');
  ok(checkQuestions({ questions: sample().questions.slice(0, 4) }, MURLI).problems[0].includes('expected 5'), 'only 4 questions');
  const b = sample();
  b.questions[0].en.q = 'Shiv Baba explains to his children.';
  ok(checkQuestions(b, MURLI).problems.some((p) => p.includes('no blank')), 'missing blank');
  const c = sample();
  c.questions[2].gu.opts = ['a', 'b', 'c'];
  ok(checkQuestions(c, MURLI).problems.some((p) => p.includes('4 options')), 'three options');
  const d = sample();
  d.questions[3].hi.opts = ['काम', 'काम', 'लोभ', 'देह-अभिमान'];
  ok(checkQuestions(d, MURLI).problems.some((p) => p.includes('same')), 'duplicate options');
  const e = sample();
  e.questions[4].ans = 2;
  ok(checkQuestions(e, MURLI).problems.some((p) => p.includes('"ans"')), 'true/false answer out of range');
}

// a stand-in for Gemini: writes `writes` in turn; the answer check picks the option text in `right`
function fakeGemini(writes, wrongOnce = false) {
  const right = sample().questions.map((q) => (q.kind === 'tf' ? TF.hi[q.ans] : q.hi.opts[q.ans]));
  const calls = { write: 0, check: 0 };
  let spoilt = !wrongOnce;
  const ask = async (_key, prompt, schema) => {
    if (schema.properties.questions) return writes[Math.min(calls.write++, writes.length - 1)]();
    calls.check++;
    const blocks = prompt.split('\n\nMurli:')[0].split(/\n(?=\d\. )/).slice(1);
    const answers = blocks.map((b, i) => {
      const opts = [...b.matchAll(/^ {3}(\d)\) (.*)$/gm)].map((m) => m[2]);
      return opts.indexOf(right[i]);
    });
    if (!spoilt) {
      spoilt = true;
      answers[1] = (answers[1] + 1) % 4; // the first check disagrees on question 2
    }
    return { answers };
  };
  return { ask, calls };
}

const quiet = () => {};

// 6. the answer check disagrees once: a second try is made and then passes
{
  const { ask, calls } = fakeGemini([sample], true);
  const qs = await makeQuestions('key', MURLI, quiet, ask);
  ok(qs.length === 5 && calls.write === 2 && calls.check === 2, `retry after a disagreement (writes ${calls.write}, checks ${calls.check})`);
}

// 7. a bad first answer (problems) is written again, the second passes
{
  const bad = () => ({ questions: sample().questions.slice(0, 3) });
  const { ask, calls } = fakeGemini([bad, sample]);
  const qs = await makeQuestions('key', MURLI, quiet, ask);
  ok(qs.length === 5 && calls.write === 2 && calls.check === 1, 'retry after problems');
}

// 8. three bad answers: gives up with a retryable error
{
  const bad = () => ({ questions: [] });
  const { ask, calls } = fakeGemini([bad]);
  let err = null;
  try {
    await makeQuestions('key', MURLI, quiet, ask);
  } catch (e) {
    err = e;
  }
  ok(err?.retry === true && calls.write === 3, 'gives up after 3 tries');
}

// 9. Gemini busy on the first try: waits (3 minutes), then the second try passes
{
  const { ask } = fakeGemini([sample]);
  let first = true;
  const busyOnce = async (...a) => {
    if (first) {
      first = false;
      throw Object.assign(new Error('busy'), { code: 'busy' });
    }
    return ask(...a);
  };
  const waits = [];
  const qs = await makeQuestions('key', MURLI, quiet, busyOnce, async (ms) => waits.push(ms));
  ok(qs.length === 5 && waits.join() === String(3 * 60000), `waits after a busy Gemini (${waits.join()})`);
}

// 10. a wrong key stops at once, without waiting or trying again
{
  const waits = [];
  let err = null;
  try {
    await makeQuestions('key', MURLI, quiet, async () => { throw Object.assign(new Error('x'), { code: 'no_key' }); }, async (ms) => waits.push(ms));
  } catch (e) {
    err = e;
  }
  ok(/key/.test(err?.message) && waits.length === 0, 'wrong key stops at once');
}

// 11. the job adds the day after tomorrow, in India time
{
  const realNow = Date.now;
  const at = (iso) => { Date.now = () => Date.parse(iso); const d = istTargetDate(); Date.now = realNow; return d; };
  ok(at('2026-12-18T03:30:00Z') === '2026-12-20', '9 AM India on 18 Dec adds 20 Dec');
  ok(at('2026-12-18T19:00:00Z') === '2026-12-21', 'after midnight India time (19 Dec) adds 21 Dec');
  ok(at('2026-12-30T05:00:00Z') === '2027-01-01', 'year end: 30 Dec adds 1 Jan');
}

console.log(`${pass} passed, ${failCount} failed`);
process.exit(failCount ? 1 : 0);
