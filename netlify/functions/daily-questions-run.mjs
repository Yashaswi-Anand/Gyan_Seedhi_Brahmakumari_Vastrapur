/* POST /api/daily-questions-run – one run of the daily question job (server/dailyQuestions.js), as a
   background function: the caller gets 202 at once, the run goes on for up to 15 minutes.
   Started by daily-questions-scheduled.mjs with a signed token; anything else is ignored.
   It never throws: Netlify starts a failed background function again, which would repeat the run. */
import { geminiKey, tokenMatches } from '../../server/dailyJob.js';
import { istHour, LAST_TRY_HOUR, runDailyQuestions } from '../../server/dailyQuestions.js';

const BUDGET_MS = 13 * 60 * 1000; // no new Gemini try after this, so the run ends inside 15 minutes

export default async (request) => {
  const started = Date.now();
  try {
    const key = await geminiKey();
    if (!tokenMatches(key, request.headers.get('x-run-token'))) {
      console.warn('daily questions: call without a valid token ignored');
      return;
    }
    // a Gemini answer may take minutes (the website allows 2); two calls a try must fit the budget
    process.env.GEMINI_TIMEOUT_MS = '200000';
    const body = await request.json().catch(() => ({}));
    const result = await runDailyQuestions({
      apiKey: key,
      date: typeof body.date === 'string' ? body.date : undefined,
      dryRun: body.dryRun === true,
      log: (line) => console.log(`daily questions: ${line}`),
      deadline: started + BUDGET_MS - 7 * 60 * 1000,
    });
    if (result.ok) console.log(`daily questions: ${result.message}`);
    else if (istHour() >= LAST_TRY_HOUR) console.error(`daily questions: FAILED, last try of the day: ${result.message}`);
    else console.warn(`daily questions: not done, the next hourly run tries again: ${result.message}`);
  } catch (err) {
    console.error('daily questions: run crashed', err);
  }
};

export const config = { background: true, path: '/api/daily-questions-run' };
