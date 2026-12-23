import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { useLang } from '@/context/LanguageContext';
import { GamesSheet } from '@/games/GameCards';
import Icon from './Icon';

const HOME = { to: '/', label: 'होम', icon: 'home' };
const RESULTS = { to: '/rank', label: 'परिणाम', icon: 'trophy' };
const SEVA = { to: '/seva', label: 'मनसा सेवा', icon: 'lotus' };
const GAMES = { to: '/games', label: 'खेल', icon: 'puzzle' };
const QA = { to: '/questions', label: 'AI', icon: 'chat' };

export default function BottomNav() {
  const { t } = useLang();
  const { isTeacher } = useApp();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // the खेल tab opens a sheet with the games; picking one opens it at /games/<game>
  const [games, setGames] = useState(false);
  // the AI tab is shown only to the teacher. Profile is the photo button at the top right of each
  // screen (components/common/ProfileButton), not a tab.
  const tabs = isTeacher ? [HOME, RESULTS, SEVA, GAMES, QA] : [HOME, RESULTS, SEVA, GAMES];
  const cols = { 4: ' four', 5: ' five', 6: ' six' }[tabs.length] || '';
  const gamesOn = pathname.startsWith('/games') || games;
  // which tab is lit, for the highlight that slides between the tabs (-1 on a screen that is not a tab, like the profile)
  const lit = tabs.findIndex((tab) => (tab === GAMES ? gamesOn : tab.to === '/' ? pathname === '/' : pathname === tab.to || pathname.startsWith(`${tab.to}/`)));
  return (
    <>
      <nav className={`nav${cols}${lit < 0 ? ' nopill' : ''}`} aria-label={t('मुख्य मेनू')} style={{ '--n': tabs.length, '--i': Math.max(lit, 0) }}>
        <span className="nav-pill" aria-hidden="true" />
        {tabs.map((tab) =>
          tab === GAMES ? (
            <button
              key={tab.to}
              type="button"
              className={gamesOn ? 'on' : ''}
              aria-haspopup="dialog"
              aria-expanded={games}
              onClick={() => setGames(true)}
            >
              <Icon name={tab.icon} size={26} />
              <span>{t(tab.label)}</span>
            </button>
          ) : (
            // only Home needs an exact match; Mansa Seva stays lit on its inner sections (/seva/program)
            <NavLink key={tab.to} to={tab.to} end={tab.to === '/'} className={({ isActive }) => (isActive ? 'on' : '')}>
              <Icon name={tab.icon} size={26} />
              <span>{t(tab.label)}</span>
            </NavLink>
          ),
        )}
      </nav>
      {games && (
        <GamesSheet
          onClose={() => setGames(false)}
          onPick={(slug) => {
            setGames(false);
            navigate(`/games/${slug}`);
          }}
        />
      )}
    </>
  );
}
