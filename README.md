# ज्ञान सीढ़ी · Gyan Seedhi

Daily Murli quiz app for Brahmakumaris Vastrapur: React 18 + Vite, in Hindi, Gujarati and English.

Members sign in with their mobile number and answer 10 questions a day: 5 murli questions and 5 self-check "chart" questions, one minute each. Their tree has one leaf for every day of the month (28 to 31), and each day of practice colours one in; points, level and the tree start again from zero on the 1st of every month. After practising they can spin the vardan wheel, and they can see their day-by-day results, badges, streaks and a monthly calendar. They can also download the day's question paper as a PDF.

## Run it

```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # production build in dist/
npm run preview      # serve the build
npm run check:i18n   # verify every Hindi string translates to English and Gujarati
```

The app uses hash routing (`/#/rank`), so `dist/` works on any static host without server rewrites.

## Folder structure

```
├── index.html                 Fonts (Noto Sans Devanagari / Gujarati) + root element
├── scripts/
│   └── check-translations.mjs Finds Hindi strings with no English/Gujarati translation
└── src/
    ├── main.jsx               Entry point, global styles
    ├── App.jsx                Providers + routes
    ├── assets/logo.webp       Centre logo
    ├── constants/config.js    Murli date, marks per question, time limit, levels, demo names
    ├── data/                  ← edit these to change the day's content
    │   ├── questions.js       Today's 5 murli questions + 5 chart questions
    │   ├── vardans.js         This month's 7 vardans for the wheel (hi/en/gu)
    │   └── badges.js          Badge list
    ├── i18n/
    │   ├── locales/en.json    Hindi → English dictionary
    │   ├── locales/gu.json    Hindi → Gujarati dictionary
    │   ├── translate.js       Lookup (exact match, then key-by-key substitution)
    │   └── calendar.js        Month/day names, option letters, language list
    ├── context/
    │   ├── LanguageContext.jsx   useLang(): lang, t(), tn(), v(), calendar names
    │   └── AppContext.jsx        useApp(): users, session, plays, spins, last quiz
    ├── hooks/
    │   └── useQuizEngine.js   Quiz state machine: timer, retries, 50:50, hint, scoring
    ├── services/
    │   ├── storage.js         localStorage (with in-memory fallback)
    │   ├── stats.js           Streaks, badges, levels, tree stages, rank list
    │   ├── scoring.js         Turns a finished quiz into a result + saved play
    │   └── pdf.js             Question-paper PDF (canvas → JPEG → PDF, no library)
    ├── utils/                 date.js, helpers.js
    ├── layouts/AppShell.jsx   Auth guard + bottom nav wrapper
    ├── pages/                 Login, Home, Rank, Profile, Quiz, Result, Wheel
    ├── components/
    │   ├── common/            Icon, Logo, TopBar, BottomNav, LanguageSwitch, PointsSplit
    │   ├── home/              PracticeCalendar
    │   ├── quiz/              QuizHeader, Timer, ProgressLadder, Lifelines, QuestionCard,
    │   │                      OptionList, MatchBoard, SelfScoreInput, AnswerFeedback, QuitSheet
    │   ├── tree/              GrowthTree, TreeBox
    │   └── wheel/             VardanWheel, WheelBlock
    └── styles/
        ├── global.css         Original design (lotus-rose theme), unchanged
        └── overrides.css      Small additions for React (nav links, wheel spin)
```

## Teacher role and daily questions

The mobile number in `TEACHER_MOBILES` (`src/constants/config.js`, currently `9427940846`) gets the **Teacher** role:

- **AI tab**: a chat with Google Gemini. The teacher writes one instruction, for example pasting the day's murli and asking for "5 मुरली प्रश्न और 5 चार्ट प्रश्न", or "10 नवंबर के प्रश्न 3 का सही उत्तर बदलो", and Gemini does the work:
  - it can look at saved questions on its own;
  - **new murli questions** come as lists in three formats, in this order: true / false (सही या गलत), fill in the blank (खाली जगह भरें) and multiple choice (सही उत्तर चुनें), 3 of each unless the teacher asks otherwise. Each question has a **checkbox**. Ticked questions go to a **ड्राफ्ट** tab (kept on that phone only, in localStorage `gs2_qa_picks_v1`), where the teacher picks a date (today or later) and publishes them all for that date. The tab disappears once it's empty. Nothing reaches Firestore before publishing;
  - every **change / delete** of an existing question shows up as a card with **Apply / Cancel**, and nothing is saved until the teacher taps Apply;
  - questions are created in Hindi, English and Gujarati, one format per step, so each step stays inside the hosting time limit;
  - the chat is kept on the teacher's phone until they tap "नई चैट".
  - **Murli from madhubanmurli.org:** when asked for questions from a murli, Gemini first asks **which date's murli** to use (unless the message already names the date), then fetches it with its `fetch_murli` tool. The server endpoint `/api/murli` (`server/murli.js`) reads `https://madhubanmurli.org/murlis/{hi|en|gu}/html/murli-YYYY-MM-DD.html`, past and upcoming dates, and turns it into labelled text (essence, question/answer, song, murli, blessing, slogan). Hindi is used by default. The chat shows "मुरली पढ़ी: date · language". The murli date can be any day, but questions are still saved only for today or later.
  - **Limits:** the AI manages questions only. It has no access to students, their accounts or their results, and it can only add, change or delete questions dated **today or later**. Past questions and their answers can't be touched. The app refuses such proposals before a card appears, and checks again when Apply is tapped.
  - **Publish:** questions the AI adds or changes are saved as **drafts** (`published: false`) that students don't see. A **"प्रकाशित करें"** bar appears at the top of the tab; after reviewing, the teacher publishes them all at once. Questions added by hand in प्रश्न सूची are published straight away.
- **सेटिंग्स tab** (teacher only): change the Gemini API key, for example to switch to a different Google account. The key is checked with Google, then stored on the server only (Netlify Blobs); phones only ever see its last 4 characters. The first save creates a **settings PIN** (4–8 digits), and every later change needs it. After 5 wrong PINs, changes lock for 15 minutes. A key saved here takes priority over the `GEMINI_API_KEY` Netlify setting. (A Claude key saved before the switch to Gemini is ignored.) If the PIN is forgotten, delete the `gyan-seedhi-secrets` blob store in Netlify (Blobs) and set the key again.
  - **Weekly limit:** an API key can't read its own bill, so the app records the tokens of every Gemini call and estimates the cost at Gemini's **paid-tier** prices, per week (Monday–Sunday, India time). Settings shows this week's requests and approximate cost against a weekly limit in USD, which the teacher sets with the PIN. At **80%** the AI tab shows a warning; at **100%** the AI chat and translate stop until next Monday or until the limit is raised. This is the app's own estimate. On Google's free tier the real cost is zero; with billing on, the real bill is in Google AI Studio / Google Cloud.
- **प्रश्न सूची** (inside the same tab): every question, grouped by date (newest first), showing category (Murli/Chart), options, correct answer, hint and murli point. The teacher can also **add**, **edit** (including the date) and **delete** questions by hand, with a confirmation step before deleting.
- **परिणाम tab**: every student's Murli, Chart and total marks for this week (Monday–Sunday) or this month, ranked by total. The top 3 are highlighted, ties share a rank (1, 1, 3), and the list updates live. The **विजेता इतिहास** tab keeps the 1st / 2nd / 3rd students of every finished week and month (last 12 of each).

Each day's quiz uses the murli questions dated today. If there are none, it uses the most recent earlier date that has murli questions. **Chart questions are fixed:** every day uses the most recent chart questions, so a new day needs only its 5 murli questions. The AI chat makes murli questions only and can't add, change or delete chart questions; the teacher changes them by hand in प्रश्न सूची (adding new chart questions on a date makes them the set from that day on).

### Translations with Gemini

The question form has **हिन्दी / English / ગુજરાતી** tabs. The teacher types in any one tab and presses **"AI से अनुवाद करें"**. Gemini fills the other two languages, and the teacher can correct them before saving. Each question stores all three versions (`i18n.hi / en / gu`), and students see their chosen language. A language that wasn't filled falls back to the main text.

Both AI features (Gemini, default model `gemini-4-hydrogen`, changeable with the `GEMINI_MODEL` environment variable) run on the server, in the Netlify Functions `netlify/functions/translate.mjs` and `netlify/functions/qa-chat.mjs` (code in `server/`), so the API key never reaches the browser. They call the Gemini API's `generateContent` over REST (`server/gemini.js`), with no SDK. Long calls stream a keep-alive response, because Netlify gives streamed responses more time than normal ones (documented up to 60 s).

**Setup:**
1. Create an API key at aistudio.google.com/apikey (sign in with a Google account → **Create API key**).
2. In the app, open **सेटिंग्स**, paste the key, and create a settings PIN. Or in Netlify, go to **Site configuration → Environment variables**, add `GEMINI_API_KEY`, and redeploy.
3. For local development, copy `.env.example` to `.env.local` and put the key there. That file is git-ignored.
4. **Free tier:** it costs nothing but has daily request limits (the chat may sometimes say to try again in a minute), and Google may use what is sent (murli text and quiz questions, no student data) to improve its models. If you turn on billing, set a spend limit in Google Cloud: `/api/translate` has no login (like the rest of the app), so the limit protects you from misuse.

If the key is missing, the chat and the translate button say the AI service isn't set up; the teacher can still add questions by hand in प्रश्न सूची.

### Questions two days ahead, added automatically (Netlify)

Every hour from **9:00 AM to 5:00 PM India time**, Netlify runs the daily question job (`server/dailyQuestions.js`) with no one involved and no computer needing to be on:

1. It picks the **day after tomorrow** (the run on 18 Dec adds 20 Dec), so a failed day still leaves a whole day to add the questions by hand. If that date already has questions (added by hand or by an earlier run), it stops at once.
2. It fetches that day's Hindi murli from madhubanmurli.org (`server/murli.js`).
3. Gemini writes 5 murli questions in Hindi, English and Gujarati: **1 खाली जगह भरें, 3 सही उत्तर चुनें, 1 सही या गलत**, each with an explanation from the murli.
4. The script checks them: the right shape, the quoted murli line really is in the murli (and holds the fill-in answer), no question gives away another's answer. Then a second Gemini pass answers them from the murli alone and must agree with every answer.
5. It saves them as published and copies the newest earlier day's **chart questions** to the date.

How it runs: `netlify/functions/daily-questions-scheduled.mjs` is a scheduled function (cron `30 3-11 * * *`, UTC). Scheduled functions may only run 30 seconds, so it starts `netlify/functions/daily-questions-run.mjs`, a background function (up to 15 minutes), which does the work. The run endpoint is public, so the scheduler signs its call with a token made from the Gemini key (`server/dailyJob.js`); other calls are ignored. It uses the same Gemini key as the app (Settings, else `GEMINI_API_KEY`).

It runs on Netlify, not GitHub Actions, because madhubanmurli.org (behind Cloudflare) refuses GitHub's servers but serves Netlify's.

Gemini models are often overloaded ("high demand"). The job tries `gemini-3.8-flash` first (change with a `DAILY_QUESTIONS_MODEL` environment variable), switches to another model the key can use when one is busy, and tries again within the run while time allows. A run that fails leaves the day empty, and the next hourly run tries again. If the 5 PM run fails too, there is still the whole next day to add the questions by hand in प्रश्न सूची. Students never lose the day: with no questions for a date, the app shows the latest earlier set.

**See what happened:** Netlify → **Logs → Functions** → `daily-questions-run` (lines start with "daily questions:"). **Run it now:** Netlify → Logs → Functions → `daily-questions-scheduled` → **Run now**. Background functions need a current Netlify plan (Free, Personal, Pro or Enterprise), not a legacy one.

**By hand on a computer:** `node scripts/daily-questions.mjs --date 2026-12-20 --dry-run` shows the questions without saving (key from `GEMINI_API_KEY` or `.env.local`). Offline tests: `npm run test:daily`.

## Firebase (database)

Questions and student results are stored in **Cloud Firestore** (Firebase project `gyan-seedhi`, location Mumbai, free Spark plan).

| Collection | Document | Written by |
|---|---|---|
| `questions` | one per question: `date`, `category` (`murli`/`chart`), `q`, `opts`, `ans`, `hint`, `exp`, `tag`, `title`, `order` | Teacher (Q/A tab) |
| `results` | id `{mobile}_{date}`: `name`, `mPts`, `cPts`, `points`, `acc`, `timeSec`, … | Each student's app, once per day |

- The web config in `src/services/firebase.js` is public by design. Access is controlled by **`firestore.rules`**. If you change that file, paste it into Firebase console → Firestore → Rules and press **Publish**.
- The rules check the format of every write, and make results write-once (a day's score can't be changed or deleted from the app).
- **Limitation:** login has no OTP, so the database can't verify who the teacher is. The teacher tabs are hidden from students, but someone with technical skill could still edit questions. To lock this down, add Firebase Authentication (phone OTP or email) and require it in the `questions` rules.
- `npm run seed:questions` copies the original 10 questions into an empty database. It does nothing if questions already exist.
- If Firestore can't be reached, the app falls back to the built-in questions so the quiz still works.

## Mansa Seva

The **मनसा सेवा** tab (`/seva`) lets a person take a sankalp of mansa seva hours and fill it day by day.

- **Program**: name, start date, total hours and hours per day. The end date is worked out from them (100 hours at 2 a day from 22 Dec ends on 9 Feb; the start date is day 1). The default of 2 hours a day is `DEFAULT_DAILY_HOURS` in `src/seva/logic.js`.
- **Deleting a program**: "Delete program" under the Program form deletes the running program and every hour added to it, after a confirmation. A completed program is final and cannot be deleted. On other phones of the same number it goes away the next time the app opens. The published Firestore rules must allow it (`allow delete` under `seva_program` in `firestore.rules`): publish the rules again after this change, or the deleted program stays in Firestore and on other phones until then.
- **Progress**: a 3D staircase (`src/seva/SevaStair.jsx`) with one step for each day of the program. A day's hours fill one step with gold (100 hours at 2 a day = 50 steps; 3 hours = one and a half steps), and the soul, a point of light, climbs to the last full step towards Shiv Baba's light in Paramdham above (earth below, stars between). Only the steps near the light are drawn, so a long program works too. The staircase can be turned with a finger (sideways in the page, every way on the whole screen; a double tap puts it back), and the button in its corner opens it on the whole screen. To make it one step per hour instead, change `stairOf` in `src/seva/logic.js`. With it: the percentage, hours done and left, "Add seva hours", the date-wise history and earlier programs. Reaching the target shows the congratulations screen once; it can be opened again later.
- **Where it is saved**: on the phone first, then in Firestore (`seva_program`, `seva_hours`), so the same mobile number sees the same seva on any phone. Hours done, the percentage and the end date are never saved; they are worked out from the entries. The sample account stays on the phone.
- **Rules**: the "Mansa Seva" section of `firestore.rules` must be published (see Firebase below) before real accounts can sync. Until then their seva stays on their own phone and is sent the next time the app opens after the rules are published.
- **Tests**: `npm run test:seva`. With the Firestore emulator running (`FIRESTORE_EMULATOR=127.0.0.1:8085`) it also tests the rules.

## Scoring

| Answer | Marks |
|---|---|
| Right on the first try | 20 |
| Right on the second try | 10 |
| Later, or time ran out | 0 |
| Chart question | the 0–20 the member enters |

Only the first attempt each day counts. Replays are marked as practice.

## Notes

- Each member's own history also stays in the browser's localStorage (`gs2_users`, `gs2_session`, `gs2_lang`). The Results tab shows a student their own day-by-day results, and every saved day is also uploaded to Firestore for the teacher.
- "नमूना खाता देखें" (the sample account) and the teacher's own practice are never uploaded.
- "नमूना खाता देखें" opens a sample account with 10 days of history.
- The quiz engine still supports a "match the pairs" question type (`type: 'match'`, `pairs: [[left, right], …]`), though today's set doesn't use it.
