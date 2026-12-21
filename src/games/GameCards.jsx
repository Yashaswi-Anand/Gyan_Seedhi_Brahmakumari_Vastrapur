/* The games as big colourful cards: in the sheet that opens from the खेल tab (GamesSheet)
   and on the games page (/games). Each card opens its game at /games/<slug>. */
import { useEffect, useRef } from 'react';

export const GAME_LIST = [
  {
    slug: 'wordle',
    key: 'wordle',
    name: 'Murli Wordle',
    about: 'Guess the murli word in 6 tries',
    art: 'wordle',
  },
  {
    slug: 'crossword',
    key: 'cw',
    name: 'Murli Crossword',
    about: 'Fill murli words in the grid, level by level',
    art: 'cw',
  },
];

/** Small picture of each game: a row of Wordle tiles, or a piece of a crossword grid. */
function Art({ kind }) {
  if (kind === 'wordle') {
    return (
      <span className="mg-art wordle" aria-hidden="true">
        {['M', 'U', 'R', 'L', 'I'].map((ch, i) => (
          <i key={ch} className={['c', 'p', 'c', 'a', 'c'][i]}>
            {ch}
          </i>
        ))}
      </span>
    );
  }
  const grid = ['Y', 'A', 'A', 'D', '', 'O', '', 'G', '', 'G', '', 'A', 'S', 'E', 'V', 'A'];
  return (
    <span className="mg-art cw" aria-hidden="true">
      {grid.map((ch, i) => (
        <i key={i} className={ch ? '' : 'x'}>
          {ch}
        </i>
      ))}
    </span>
  );
}

/** `info` = { wordle: 'text', crossword: 'text' } shown under each card's line (optional). */
export function GameCards({ onPick, info = {} }) {
  return (
    <div className="mg-cards">
      {GAME_LIST.map((g) => (
        <button type="button" key={g.slug} className={`mg-gcard ${g.art}`} onClick={() => onPick(g.slug)}>
          <span className="mg-gcard-text">
            <b>{g.name}</b>
            <span>{g.about}</span>
            {info[g.slug] && <small>{info[g.slug]}</small>}
            <em>Play ›</em>
          </span>
          <Art kind={g.art} />
        </button>
      ))}
    </div>
  );
}

/** Bottom sheet with the games, opened from the खेल tab. */
export function GamesSheet({ onPick, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    ref.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="mg-ov mg-ov-anim" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="mg-sheet mg-gsheet" role="dialog" aria-modal="true" aria-label="Murli Games" tabIndex={-1} ref={ref} lang="en">
        <span className="mg-grab" aria-hidden="true" />
        <div className="mg-gsheet-head">
          <h3>🪷 Murli Games</h3>
          <p>Play with murli words. Pick a game.</p>
        </div>
        <GameCards onPick={onPick} />
        <button type="button" className="mg-gsheet-close" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
}
