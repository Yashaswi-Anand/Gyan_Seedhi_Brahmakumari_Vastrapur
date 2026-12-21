/* Murli Wordle: 5 letters, 6 tries, English or Hinglish; Word of the day (saved) or Practice (never saved). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clueOf,
  dailyEntry,
  evaluate,
  isMurliGuess,
  istToday,
  keyColours,
  murliSuggestions,
  MAX_TRIES,
  MODE_NAMES,
  MODES,
  practiceEntry,
  streakStats,
  untilNextDay,
  wordleDayNumber,
  wordleStatus,
  wordleWinDays,
  WORD_LEN,
} from './logic';
import { Choice, ClueChips, Keyboard, SettingsGroup, Sheet } from './parts';

const MODE_KEY = 'mg_wordle_mode';

const ERRORS = {
  BAD_GUESS: `Fill all ${WORD_LEN} letters`,
  ALREADY_FINISHED: 'You have already finished this word today',
  DAY_CHANGED: 'A new day has started. Loading today’s word…',
};

/** The murli line with the answer word highlighted. */
function MurliLine({ line, word }) {
  const m = new RegExp(`\\b${word}\\b`, 'i').exec(line);
  if (!m) return line;
  return (
    <>
      {line.slice(0, m.index)}
      <mark>{m[0]}</mark>
      {line.slice(m.index + m[0].length)}
    </>
  );
}

/** Pop-up card over the board when a guess is not a word from the murlis. */
function NotMurliWord({ word, picks, count, onPick, onClose }) {
  return (
    <div className="mg-nope" role="alert" onClick={onClose}>
      <div className="card" onClick={(e) => e.stopPropagation()}>
        <button type="button" className="x" aria-label="Close" onClick={onClose}>
          ✕
        </button>
        <div className="lotus" aria-hidden="true">
          🪷
        </div>
        <div className="tiles" aria-label={word}>
          {[...word].map((ch, i) => (
            <span key={i} style={{ animationDelay: `${i * 0.06}s` }}>
              {ch}
            </span>
          ))}
        </div>
        <h3>Not a murli word</h3>
        <p>
          Guess with words Baba speaks in the murli{count ? <> · {count.toLocaleString('en-IN')} words</> : null}.
        </p>
        {picks.length > 0 && (
          <>
            <small className="try">Try one of these</small>
            <div className="picks">
              {picks.map((w) => (
                <button type="button" key={w} onClick={() => onPick(w)}>
                  {w}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function Countdown() {
  const [t, setT] = useState(untilNextDay);
  useEffect(() => {
    const id = setInterval(() => setT(untilNextDay()), 1000);
    return () => clearInterval(id);
  }, []);
  return <b>{t}</b>;
}

export default function WordleGame({ games, toast, active, settingsOpen, openSettings, closeSettings }) {
  const { wordlePlay, submitGuess, clueLang, setClueLang, stats } = games;
  // the chosen word language is kept on this phone (settings ⚙)
  const [mode, setMode] = useState(() => {
    try {
      return localStorage.getItem(MODE_KEY) === 'hg' ? 'hg' : 'en';
    } catch {
      return 'en';
    }
  });
  const [kind, setKind] = useState('daily');
  const [today, setToday] = useState(istToday);
  const [practice, setPractice] = useState(null); // { entry, guesses }
  const [stack, setStack] = useState('');
  const [flipRow, setFlipRow] = useState(-1);
  const [busy, setBusy] = useState(false);
  // set at once on submit, so a fast double tap can't send the same guess twice
  const submitting = useRef(false);
  const [shake, setShake] = useState(0);
  const [showClue, setShowClue] = useState(false);
  const [nope, setNope] = useState(null); // { word, picks }: the last guess was not a murli word
  // words from past murlis (about 50 KB): loaded when Wordle opens, not with the rest of the app
  const [murliWords, setMurliWords] = useState(null);
  useEffect(() => {
    let on = true;
    import('@/data/murliWords').then((m) => on && setMurliWords(m.MURLI_WORDS)).catch(() => {});
    return () => {
      on = false;
    };
  }, []);

  const daily = kind === 'daily';
  const entry = useMemo(
    () => (daily ? dailyEntry(mode, today) : practice?.entry || dailyEntry(mode, today)),
    [daily, mode, today, practice],
  );
  const word = entry[0];
  const guesses = daily ? wordlePlay(today, mode).guesses : practice?.guesses || [];
  const status = wordleStatus(guesses, word);
  const playing = status === 'in_progress';
  const wStreak = streakStats(wordleWinDays(stats.plays), today);

  const reset = () => {
    setStack('');
    setFlipRow(-1);
    setBusy(false);
    setShowClue(false);
    setNope(null);
  };

  const newPractice = useCallback(
    (m = mode) => setPractice((p) => ({ entry: practiceEntry(m, p && p.entry[0]), guesses: [] })),
    [mode],
  );

  // a new India day while the app is open: show the new word (spec T3)
  useEffect(() => {
    const check = () => {
      const t = istToday();
      if (t !== today) {
        setToday(t);
        reset();
      }
    };
    const id = setInterval(check, 30000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(id);
      document.removeEventListener('visibilitychange', check);
    };
  }, [today]);

  const chooseMode = (m) => {
    if (m === mode) return;
    setMode(m);
    try {
      localStorage.setItem(MODE_KEY, m);
    } catch {
      /* private mode: just not remembered */
    }
    reset();
    if (!daily) newPractice(m);
  };
  const chooseKind = (k) => {
    if (k === kind && k === 'daily') return;
    setKind(k);
    reset();
    if (k === 'practice') newPractice();
  };

  const press = useCallback(
    (k) => {
      if (!playing || busy) return;
      setNope(null);
      setStack((s) => (s.length >= WORD_LEN ? s : s + k));
    },
    [playing, busy],
  );
  const del = useCallback(() => {
    if (!playing || busy) return;
    setNope(null);
    setStack((s) => s.slice(0, -1));
  }, [playing, busy]);

  const submit = useCallback(() => {
    if (!playing || busy || submitting.current) return;
    if (stack.length < WORD_LEN) {
      toast(ERRORS.BAD_GUESS);
      setShake((n) => n + 1);
      return;
    }
    if (!isMurliGuess(stack, murliWords)) {
      setNope({ word: stack, picks: murliSuggestions(stack, mode, word) });
      setShake((n) => n + 1);
      return;
    }
    setNope(null);
    let result;
    if (daily) {
      result = submitGuess(mode, stack, today, word);
      if (!result.ok) {
        toast(ERRORS[result.error] || 'Please try again');
        if (result.error === 'DAY_CHANGED') {
          setToday(istToday());
          reset();
        }
        return;
      }
    } else {
      const g = [...guesses, stack];
      setPractice((p) => ({ ...p, guesses: g }));
      result = { ok: true, status: wordleStatus(g, word), tries: g.length };
    }
    submitting.current = true;
    setFlipRow(guesses.length);
    setStack('');
    setBusy(true);
    setTimeout(() => {
      submitting.current = false;
      setBusy(false);
      setFlipRow(-1);
      if (result.status === 'won') {
        const sk = daily ? streakStats([...wordleWinDays(stats.plays), today], today).current : 0;
        toast(daily ? `🎉 Well done! 🔥 ${sk} day streak` : '🎉 Well done!');
      }
    }, WORD_LEN * 180 + 600);
  }, [playing, busy, stack, murliWords, daily, submitGuess, mode, today, word, guesses, toast, stats.plays]);

  // physical keyboard
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target?.tagName === 'INPUT') return;
      if (document.querySelector('.mg-ov')) return;
      if (e.key === 'Escape') setNope(null);
      else if (e.key === 'Enter') {
        e.preventDefault(); // or a focused button (e.g. Practice) is pressed too and clears the row
        submit();
      }
      else if (e.key === 'Backspace') del();
      else if (/^[a-zA-Z]$/.test(e.key)) press(e.key.toUpperCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [active, submit, del, press]);

  const colours = keyColours(busy ? guesses.slice(0, -1) : guesses, word);
  const resultFor = (m) => {
    const s = wordlePlay(today, m).status;
    return s === 'won' ? ' ✓' : s === 'lost' ? ' ✗' : '';
  };

  return (
    <section aria-label="Wordle">
      <button type="button" className="mg-now" onClick={openSettings} aria-label="Game settings">
        <span>{mode === 'en' ? '🔤' : '🪷'} {MODE_NAMES[mode]}</span>
        <span>{daily ? '☀️ Word of the day' : '🎯 Practice'}</span>
        <span className="g">⚙ Change</span>
      </button>
      <div className="mg-info">
        <span>
          {daily ? (
            <>
              Word <b>#{wordleDayNumber(today)}</b> · {today.split('-').reverse().join('-')}
            </>
          ) : (
            'Practice · does not count for streak'
          )}
        </span>
        <span>
          {wStreak.doneToday ? 'Today’s streak is safe ✓' : wStreak.current > 0 ? 'Solve today to keep your streak' : ''}
        </span>
      </div>

      <div className="mg-boardw">
      {nope && (
        <NotMurliWord
          word={nope.word}
          picks={nope.picks}
          count={murliWords ? murliWords.size : 0}
          onClose={() => setNope(null)}
          onPick={(w) => {
            setNope(null);
            setStack(w);
          }}
        />
      )}
      <div className="mg-board" aria-label="Guesses">
        {Array.from({ length: MAX_TRIES }, (_, r) => {
          const g = guesses[r];
          const st = g ? evaluate(g, word) : null;
          const cells = g || (r === guesses.length && playing ? stack : '');
          return (
            <div key={`${r}-${r === guesses.length ? shake : 0}`} className={`mg-row${r === guesses.length && shake ? ' shake' : ''}`}>
              {Array.from({ length: WORD_LEN }, (_, c) => {
                const ch = cells[c] || '';
                let cls = 'mg-tile';
                let style;
                if (st) {
                  cls += ` ${st[c]}`;
                  if (r === flipRow) {
                    cls += ' flip';
                    style = { animationDelay: `${c * 0.18}s` };
                  }
                } else if (ch) cls += ' fill';
                return (
                  <div key={c} className={cls} style={style} aria-label={ch ? `${ch}${st ? ` ${{ c: 'right spot', p: 'wrong spot', a: 'not in word' }[st[c]]}` : ''}` : 'empty'}>
                    {ch}
                  </div>
                );
              })}
            </div>
          );
        })}
      </div>
      </div>

      {playing && showClue && (
        <div className="mg-clue">
          <ClueChips value={clueLang} onChange={setClueLang} />
          {clueOf(word, clueLang)}{' '}
          <small className="muted">
            ({WORD_LEN} letters{mode === 'hg' ? ', Hinglish spelling' : ''})
          </small>
        </div>
      )}

      {(playing || busy) && (
        <>
          <div className="mg-pad">
            <div className="mg-acts sm">
              <button type="button" onClick={del} aria-label="Delete letter">
                ⌫ Delete
              </button>
              <button type="button" aria-pressed={showClue} onClick={() => setShowClue((v) => !v)}>
                💡 Clue
              </button>
              <button type="button" className="go" onClick={submit}>
                ✓ Submit
              </button>
            </div>
            <Keyboard onKey={press} colours={colours} />
          </div>
          <div className="mg-legend">
            <span>
              <i style={{ background: 'var(--ok)' }} />
              Right spot
            </span>
            <span>
              <i style={{ background: 'var(--pre)' }} />
              Wrong spot
            </span>
            <span>
              <i style={{ background: 'var(--abs)' }} />
              Not in word
            </span>
          </div>
        </>
      )}

      {!playing && !busy && (
        <div className="mg-res">
          <h3>{status === 'won' ? `🎉 You got it in ${guesses.length}/${MAX_TRIES}` : daily ? 'Today’s word was' : 'The word was'}</h3>
          <div className="word">{word}</div>
          <div className="meaning">{clueOf(word, clueLang)}</div>
          <div className="bh">
            <small>📖 Murli bhav</small>
            <MurliLine line={entry[1]} word={word} />
          </div>
          {daily && (
            <div className="nx">
              Next word in <Countdown />
            </div>
          )}
          <div className="btns">
            {daily ? (
              <button type="button" className="mg-btn2" onClick={() => chooseKind('practice')}>
                🎯 Play practice
              </button>
            ) : (
              <button type="button" className="mg-btn2" onClick={() => { reset(); newPractice(); }}>
                🎯 New practice word
              </button>
            )}
          </div>
        </div>
      )}

      {settingsOpen && (
        <Sheet title="⚙ Wordle settings" onClose={closeSettings}>
          <SettingsGroup label="Word language">
            <Choice icon="🔤" title="English" sub={`Words like PEACE, DRAMA${resultFor('en') ? ` · today${resultFor('en')}` : ''}`} on={mode === 'en'} onClick={() => chooseMode('en')} />
            <Choice icon="🪷" title="Hinglish" sub={`Words like GYAAN, SWARG${resultFor('hg') ? ` · today${resultFor('hg')}` : ''}`} on={mode === 'hg'} onClick={() => chooseMode('hg')} />
          </SettingsGroup>
          <SettingsGroup label="Play">
            <Choice icon="☀️" title="Word of the day" sub="One word a day for everyone · keeps your streak" on={daily} onClick={() => !daily && chooseKind('daily')} />
            <Choice icon="🎯" title="Practice" sub="New word every time · no streak" on={!daily} onClick={() => daily && chooseKind('practice')} />
          </SettingsGroup>
          <SettingsGroup label="Clue language">
            <Choice icon="📘" title="English clues" on={clueLang === 'e'} onClick={() => setClueLang('e')} />
            <Choice icon="📙" title="Hinglish clues" on={clueLang === 'h'} onClick={() => setClueLang('h')} />
          </SettingsGroup>
          <button type="button" className="mg-btn2 mg-setdone" onClick={closeSettings}>
            Done
          </button>
        </Sheet>
      )}
    </section>
  );
}
