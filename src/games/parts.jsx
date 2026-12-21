/* Small pieces shared by the two games: keyboard, clue-language chips, toast, sheets, stats. */
import { useEffect, useRef, useState } from 'react';
import { lastDays, LEVEL_COUNT, MODE_NAMES, MODES, wordleModeStats, wordleWinDays, crosswordDoneDays } from './logic';

const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];

/** One choice in a settings sheet: a big tappable card with an icon, a title and a short line. */
export function Choice({ icon, title, sub, on, onClick }) {
  return (
    <button type="button" className={`mg-opt${on ? ' on' : ''}`} aria-pressed={on} onClick={onClick}>
      <span className="ic" aria-hidden="true">
        {icon}
      </span>
      <span className="tx">
        <b>{title}</b>
        {sub && <small>{sub}</small>}
      </span>
      <span className="ck" aria-hidden="true">
        {on ? '✓' : ''}
      </span>
    </button>
  );
}

/** A titled group of choices in a settings sheet. */
export function SettingsGroup({ label, children }) {
  return (
    <div className="mg-setg" role="group" aria-label={label}>
      <h4>{label}</h4>
      <div className="mg-opts">{children}</div>
    </div>
  );
}

/** On-screen A-Z keyboard. `colours` = { letter: 'c' | 'p' | 'a' } for Wordle. */
export function Keyboard({ onKey, colours = {} }) {
  return (
    <div className="mg-kb">
      {ROWS.map((row) => (
        <div className="mg-krow" key={row}>
          {[...row].map((k) => (
            <button type="button" key={k} className={`mg-key ${colours[k] || ''}`} onClick={() => onKey(k)}>
              {k}
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}

/** English / Hinglish clue switch. `long` adds the word "clues"; `seg` draws it as one joined toggle. */
export function ClueChips({ value, onChange, long = false, seg = false }) {
  return (
    <div className={`mg-chips${seg ? ' seg' : ''}`} role="group" aria-label="Clue language">
      {[
        ['e', 'English'],
        ['h', 'Hinglish'],
      ].map(([k, label]) => (
        <button type="button" key={k} className={value === k ? 'on' : ''} aria-pressed={value === k} onClick={() => onChange(k)}>
          {label}
          {long && <span className="w"> clues</span>}
        </button>
      ))}
    </div>
  );
}

export function Toast({ text }) {
  if (!text) return null;
  return (
    <div className="mg-toast" role="status">
      {text}
    </div>
  );
}

/** Bottom sheet; closes on the ✕, a tap outside, or Escape. */
export function Sheet({ title, onClose, children }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="mg-ov mg-ov-anim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mg-sheet" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} ref={ref}>
        <h3>
          {title}
          <button type="button" aria-label="Close" onClick={onClose}>
            ✕
          </button>
        </h3>
        {children}
      </div>
    </div>
  );
}

/** How to play, with a tab for each game; opens on the game being played. */
export function HelpSheet({ onClose, game = 'wordle' }) {
  const [tab, setTab] = useState(game === 'cw' ? 'cw' : 'wordle');
  return (
    <Sheet title="How to play" onClose={onClose}>
      <div className="mg-seg small" role="tablist" aria-label="Game">
        <button type="button" role="tab" aria-selected={tab === 'wordle'} className={tab === 'wordle' ? 'on' : ''} onClick={() => setTab('wordle')}>
          🟩 Wordle
        </button>
        <button type="button" role="tab" aria-selected={tab === 'cw'} className={tab === 'cw' ? 'on' : ''} onClick={() => setTab('cw')}>
          🧩 Crossword
        </button>
      </div>
      {tab === 'wordle' ? (
        <div role="tabpanel" aria-label="Wordle">
          <p>
            Guess the hidden murli word in <b>6 tries</b>. Every word has <b>5 letters</b>. Choose <b>English</b> or{' '}
            <b>Hinglish</b> (Hindi words in English letters). Everyone gets the same Word of the day; Practice gives
            unlimited extra words.
          </p>
          <p>
            Each guess must be a <b>real word from the murlis</b> (like PEACE, SWARG or GYAAN). Random letters like
            AEDSF are not accepted.
          </p>
          <p>
            <span className="mg-mini" style={{ background: 'var(--ok)' }}>A</span> Right letter, right spot
            <br />
            <span className="mg-mini" style={{ background: 'var(--pre)' }}>A</span> Letter is in the word, wrong spot
            <br />
            <span className="mg-mini" style={{ background: 'var(--abs)' }}>A</span> Letter is not in the word
          </p>
          <p>
            💡 <b>Clue</b> gives a meaning clue. Switch it between English and Hinglish. It is free and does not affect
            your streak.
          </p>
          <h4>🔥 Streak</h4>
          <p>
            Solve the Word of the day (English or Hinglish) to keep your Wordle streak. A new word comes every day at
            midnight. Practice does not count. Miss a day and the streak restarts.
          </p>
        </div>
      ) : (
        <div role="tabpanel" aria-label="Crossword">
          <p>
            Tap a square, then type with the keyboard below. Tap the same square again to switch between Across and
            Down. Use ◀ ▶ to move between clues.
          </p>
          <ul>
            <li>
              <b>✓ Check</b> marks wrong letters in red.
            </li>
            <li>
              <b>💡 Reveal</b> fills the selected square with its letter.
            </li>
            <li>Finish a level to unlock the next one. There are 12 levels.</li>
            <li>Your letters are saved as you type, so you can stop and come back later.</li>
          </ul>
          <h4>🔥 Streak</h4>
          <p>
            Finish at least one level on a day to keep your Crossword streak. Two levels on the same day still count
            as one day. Miss a day and the streak restarts.
          </p>
        </div>
      )}
      <p className="tiny">Games are just for joy: they give no quiz points, badges or wheel spins.</p>
    </Sheet>
  );
}

function Dots({ days, today, label }) {
  return (
    <div className="mg-dots" aria-label={label}>
      {lastDays(days, today).map((d) => (
        <div key={d.key} className={`mg-dot${d.won ? ' w' : ''}${d.today ? ' t' : ''}`} title={d.key} />
      ))}
    </div>
  );
}

/** The "Games" block: streaks, per-mode table and 14-day dots for both games (spec section 6.5). */
export function GamesStats({ stats }) {
  const { today, plays, progress, wordle: w, crossword: c, levelsDone } = stats;
  return (
    <>
      <h4>🟩 Wordle</h4>
      <div className="mg-stats">
        <div className="mg-stat">
          <b>🔥 {w.current}</b>
          <span>Current streak (days)</span>
        </div>
        <div className="mg-stat">
          <b>🏆 {w.best}</b>
          <span>Best streak</span>
        </div>
      </div>
      <table className="mg-t">
        <thead>
          <tr>
            <th />
            <th>Played</th>
            <th>Won</th>
            <th>Avg tries</th>
          </tr>
        </thead>
        <tbody>
          {MODES.map((m) => {
            const s = wordleModeStats(plays, m);
            return (
              <tr key={m}>
                <td>
                  <b>{MODE_NAMES[m]}</b>
                </td>
                <td>{s.played}</td>
                <td>{s.won}</td>
                <td>{s.avg}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p className="mg-sub">Last 14 days (green = solved)</p>
      <Dots days={wordleWinDays(plays)} today={today} label="Wordle, last 14 days" />
      <h4>🧩 Crossword</h4>
      <div className="mg-stats">
        <div className="mg-stat">
          <b>🔥 {c.current}</b>
          <span>Current streak (days)</span>
        </div>
        <div className="mg-stat">
          <b>
            {levelsDone}/{LEVEL_COUNT}
          </b>
          <span>Levels done</span>
        </div>
      </div>
      <p className="mg-sub">
        Best streak: <b>{c.best}</b> · Last 14 days (green = level finished)
      </p>
      <Dots days={crosswordDoneDays(progress)} today={today} label="Crossword, last 14 days" />
    </>
  );
}
