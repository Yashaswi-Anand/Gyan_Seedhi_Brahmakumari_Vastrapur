/* Murli Wordle: 5 letters, 6 tries, English or Hinglish; Word of the day (saved) or Practice (never saved). */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  clueOf,
  dailyEntry,
  evaluate,
  istToday,
  keyColours,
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
import { ClueChips, Keyboard } from './parts';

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

function Countdown() {
  const [t, setT] = useState(untilNextDay);
  useEffect(() => {
    const id = setInterval(() => setT(untilNextDay()), 1000);
    return () => clearInterval(id);
  }, []);
  return <b>{t}</b>;
}

export default function WordleGame({ games, toast, active }) {
  const { wordlePlay, submitGuess, clueLang, setClueLang, stats } = games;
  const [mode, setMode] = useState('en');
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
      setStack((s) => (s.length >= WORD_LEN ? s : s + k));
    },
    [playing, busy],
  );
  const del = useCallback(() => {
    if (!playing || busy) return;
    setStack((s) => s.slice(0, -1));
  }, [playing, busy]);

  const submit = useCallback(() => {
    if (!playing || busy || submitting.current) return;
    if (stack.length < WORD_LEN) {
      toast(ERRORS.BAD_GUESS);
      setShake((n) => n + 1);
      return;
    }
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
  }, [playing, busy, stack, daily, submitGuess, mode, today, word, guesses, toast, stats.plays]);

  // physical keyboard
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target?.tagName === 'INPUT') return;
      if (document.querySelector('.mg-ov')) return;
      if (e.key === 'Enter') submit();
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
      <div className="mg-seg" role="tablist" aria-label="Language">
        {MODES.map((m) => (
          <button type="button" key={m} role="tab" aria-selected={mode === m} className={mode === m ? 'on' : ''} onClick={() => chooseMode(m)}>
            {MODE_NAMES[m]}
            {resultFor(m)}
          </button>
        ))}
      </div>
      <div className="mg-seg small" role="tablist" aria-label="Game type">
        <button type="button" role="tab" aria-selected={daily} className={daily ? 'on' : ''} onClick={() => chooseKind('daily')}>
          ☀️ Word of the day
        </button>
        <button type="button" role="tab" aria-selected={!daily} className={!daily ? 'on' : ''} onClick={() => chooseKind('practice')}>
          🎯 Practice
        </button>
      </div>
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
    </section>
  );
}
