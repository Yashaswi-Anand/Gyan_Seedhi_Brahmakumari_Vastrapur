/* "Games" tab: a menu of the games (/games), and each game on its own page
   (/games/wordle, /games/crossword), so the phone's back button returns to the menu.
   Murli Wordle and Murli Crossword (spec: Murli-Games-DB-Spec v1.0).
   The games are in English / Hinglish only and do not follow the app's language switch.
   They give no quiz points, badges or wheel spins. */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import Icon from '@/components/common/Icon';
import ProfileButton from '@/components/common/ProfileButton';
import { useApp } from '@/context/AppContext';
import CrosswordGame from '@/games/CrosswordGame';
import { GAME_LIST, GameCards } from '@/games/GameCards';
import { LEVEL_COUNT } from '@/games/logic';
import { GamesStats, HelpSheet, Sheet, Toast } from '@/games/parts';
import { useGames } from '@/games/useGames';
import WordleGame from '@/games/WordleGame';

const GAMES = Object.fromEntries(GAME_LIST.map((g) => [g.slug, g]));

export default function GamesPage() {
  const { user } = useApp();
  const games = useGames(user.mobile);
  const { game: slug } = useParams();
  const navigate = useNavigate();
  const [sheet, setSheet] = useState(null); // 'help' | 'stats' | 'settings'
  const [toastText, setToastText] = useState('');
  const timer = useRef(null);

  const toast = useCallback((text) => {
    clearTimeout(timer.current);
    setToastText(text);
    timer.current = setTimeout(() => setToastText(''), 2000);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  if (slug && !GAMES[slug]) return <Navigate to="/games" replace />;
  // each game draws its own settings sheet; the ⚙ in the top bar opens it
  const settings = {
    settingsOpen: sheet === 'settings',
    openSettings: () => setSheet('settings'),
    closeSettings: () => setSheet(null),
  };
  const current = slug ? GAMES[slug] : null;
  const { wordle: w, crossword: c, levelsDone } = games.stats;
  const info = {
    wordle: `🔥 ${w.current} day streak · ${w.doneToday ? 'today’s word done ✓' : 'today’s word is waiting'}`,
    crossword: `🔥 ${c.current} day streak · ${levelsDone} of ${LEVEL_COUNT} levels done`,
  };

  return (
    <div className="mg" lang="en">
      <div className="mg-top">
        {current && (
          <button type="button" className="mg-ibtn" aria-label="Back to games" onClick={() => navigate('/games')}>
            <Icon name="back" size={22} />
          </button>
        )}
        <h1 className={current ? 'in' : ''}>{current ? current.name : '🪷 Murli Games'}</h1>
        {current && (
          <button type="button" className="mg-ibtn" aria-label="Game settings" onClick={() => setSheet('settings')}>
            <Icon name="gear" size={21} />
          </button>
        )}
        <button type="button" className="mg-ibtn" aria-label="How to play" onClick={() => setSheet('help')}>
          <Icon name="book" size={21} />
        </button>
        <button type="button" className="mg-ibtn" aria-label="My game stats" onClick={() => setSheet('stats')}>
          <Icon name="trophy" size={22} />
        </button>
        {!current && <ProfileButton />}
      </div>

      {!current && <GameCards onPick={(s) => navigate(`/games/${s}`)} info={info} />}
      {slug === 'wordle' && <WordleGame games={games} toast={toast} active={!sheet} {...settings} />}
      {slug === 'crossword' && <CrosswordGame games={games} toast={toast} active={!sheet} {...settings} />}

      {sheet === 'help' && <HelpSheet game={current ? current.key : 'wordle'} onClose={() => setSheet(null)} />}
      {sheet === 'stats' && (
        <Sheet title="My game stats" onClose={() => setSheet(null)}>
          <GamesStats stats={games.stats} />
        </Sheet>
      )}
      <Toast text={toastText} />
    </div>
  );
}
