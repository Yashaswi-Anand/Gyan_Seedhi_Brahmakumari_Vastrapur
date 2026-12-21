/* Downloads past murlis from madhubanmurli.org as plain text, for building the games' word lists
   (scripts/build-murli-words.mjs). Saved in .data/murlis/{lang}/{date}.txt (git-ignored); a date
   already saved is skipped, so the script can be stopped and started again.
   It waits between requests so the site is not loaded heavily.

   node scripts/fetch-murlis.mjs [--from 2024-01-01] [--to 2026-12-20] [--every 5] [--lang en,hi] */
import fs from 'node:fs';
import path from 'node:path';
import { fetchMurli } from '../server/murli.js';

const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : def;
};
const from = arg('from', '2024-01-01');
const to = arg('to', '2026-12-20');
const every = Number(arg('every', '5'));
const langs = arg('lang', 'en,hi').split(',');
const PAUSE_MS = 1200;

const DAY = 864e5;
const dates = [];
for (let t = Date.parse(from); t <= Date.parse(to); t += every * DAY) dates.push(new Date(t).toISOString().slice(0, 10));

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let saved = 0;
let missing = 0;
for (const lang of langs) {
  const dir = path.join('.data', 'murlis', lang);
  fs.mkdirSync(dir, { recursive: true });
  for (const date of dates) {
    const file = path.join(dir, `${date}.txt`);
    if (fs.existsSync(file)) continue;
    try {
      const { text } = await fetchMurli(date, lang);
      fs.writeFileSync(file, text);
      saved++;
    } catch (err) {
      missing++;
      console.log(`${lang} ${date}: ${err.code || err.message}`);
      if (err.code === 'site_error' || err.code === 'site_unreachable') await sleep(10000);
    }
    await sleep(PAUSE_MS);
  }
  console.log(`${lang}: done (${fs.readdirSync(dir).length} murlis saved in ${dir})`);
}
console.log(`saved ${saved} new, ${missing} not found`);
