/* Runs the daily question job by hand (it normally runs on Netlify, see server/dailyQuestions.js).

   node scripts/daily-questions.mjs [--date YYYY-MM-DD] [--dry-run]
     --date     the day to add (default: the day after tomorrow in India time)
     --dry-run  write nothing, print the questions (SHOW_ALL=1 prints them in full)
   The Gemini key comes from GEMINI_API_KEY or .env.local (git-ignored). Exit code 1 on failure. */
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { runDailyQuestions } from '../server/dailyQuestions.js';

const envFile = fileURLToPath(new URL('../.env.local', import.meta.url));
if (existsSync(envFile)) process.loadEnvFile(envFile);
// no one is waiting: give a slow Gemini answer up to 5 minutes (the website allows 2)
process.env.GEMINI_TIMEOUT_MS ||= '300000';

const argv = process.argv.slice(2);
const at = argv.indexOf('--date');
const result = await runDailyQuestions({
  apiKey: (process.env.GEMINI_API_KEY || '').trim(),
  date: at >= 0 ? argv[at + 1] : undefined,
  dryRun: argv.includes('--dry-run'),
});
console.log(result.ok ? result.message : `failed: ${result.message}`);
if (result.questions && process.env.SHOW_ALL) console.log(JSON.stringify(result.questions, null, 2));
process.exit(result.ok ? 0 : 1);
