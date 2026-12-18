/* Every hour from 9:00 AM to 5:00 PM India time (03:30-11:30 UTC): starts a run of the daily question job.
   A scheduled function may only run 30 seconds, so it just starts the background function
   (daily-questions-run.mjs, up to 15 minutes), which does the work. A day that already has its
   questions makes that run stop at once. Run it by hand: Netlify → Logs → Functions →
   daily-questions-scheduled → Run now. */
import { geminiKey, RUN_PATH, runToken } from '../../server/dailyJob.js';

export default async () => {
  const key = await geminiKey();
  if (!key) {
    console.error('daily questions: no Gemini key (GEMINI_API_KEY or the app settings)');
    return new Response('no key', { status: 500 });
  }
  const res = await fetch(new URL(RUN_PATH, process.env.URL), {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-run-token': runToken(key) },
    body: '{}',
  });
  console.log(`daily questions: run started (${res.status})`);
  return new Response('started', { status: 200 });
};

export const config = { schedule: '30 3-11 * * *' };
