/* "Games" tab: Murli Wordle and Murli Crossword (spec: Murli-Games-DB-Spec v1.0).
   The games are in English / Hinglish only and do not follow the app's language switch.
   They give no quiz points, badges or wheel spins. */
import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '@/components/common/Icon';
import { useApp } from '@/context/AppContext';
import CrosswordGame from '@/games/CrosswordGame';
import { GamesStats, HelpSheet, Sheet, Toast } from '@/games/parts';
import { useGames } from '@/games/useGames';
import WordleGame from '@/games/WordleGame';

export default function GamesPage() {
  const { user } = useApp();
  const games = useGames(user.mobile);
  const [game, setGame] = useState('wordle');
  const [sheet, setSheet] = useState(null); // 'help' | 'stats'
  const [toastText, setToastText] = useState('');
  const timer = useRef(null);

  const toast = useCallback((text) => {
    clearTimeout(timer.current);
    setToastText(text);
    timer.current = setTimeout(() => setToastText(''), 2000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  const { wordle: w, crossword: c } = games.stats;
  return (
    <div className="mg" lang="en">
      <div className="mg-top">
        <h1>🪷 Murli Games</h1>
        <button type="button" className="mg-ibtn" aria-label="How to play" onClick={() => setSheet('help')}>
          <Icon name="book" size={21} />
        </button>
        <button type="button" className="mg-ibtn" aria-label="My game stats" onClick={() => setSheet('stats')}>
          <Icon name="trophy" size={22} />
        </button>
      </div>
      <div className="mg-seg" role="tablist" aria-label="Game">
        <button type="button" role="tab" aria-selected={game === 'wordle'} className={game === 'wordle' ? 'on' : ''} onClick={() => setGame('wordle')}>
          🟩 Wordle 🔥{w.current}
        </button>
        <button type="button" role="tab" aria-selected={game === 'cw'} className={game === 'cw' ? 'on' : ''} onClick={() => setGame('cw')}>
          🧩 Crossword 🔥{c.current}
        </button>
      </div>
      {game === 'wordle' ? (
        <WordleGame games={games} toast={toast} active={!sheet} />
      ) : (
        <CrosswordGame games={games} toast={toast} active={!sheet} />
      )}
      {sheet === 'help' && <HelpSheet game={game} onClose={() => setSheet(null)} />}
      {sheet === 'stats' && (
        <Sheet title="My game stats" onClose={() => setSheet(null)}>
          <GamesStats stats={games.stats} />
        </Sheet>
      )}
      <Toast text={toastText} />
    </div>
  );
}
