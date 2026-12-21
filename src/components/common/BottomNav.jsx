import { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { useLang } from '@/context/LanguageContext';
import { GamesSheet } from '@/games/GameCards';
import Icon from './Icon';

const HOME = { to: '/', label: 'होम', icon: 'home' };
const RESULTS = { to: '/rank', label: 'परिणाम', icon: 'trophy' };
const GAMES = { to: '/games', label: 'खेल', icon: 'puzzle' };
const QA = { to: '/questions', label: 'AI', icon: 'chat' };
const PROFILE = { to: '/profile', label: 'प्रोफ़ाइल', icon: 'user' };

export default function BottomNav() {
  const { t } = useLang();
  const { isTeacher } = useApp();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  // the खेल tab opens a sheet with the games; picking one opens it at /games/<game>
  const [games, setGames] = useState(false);
  // the AI tab is shown only to the teacher (Settings is a section of the Profile page)
  const tabs = isTeacher ? [HOME, RESULTS, GAMES, QA, PROFILE] : [HOME, RESULTS, GAMES, PROFILE];
  const cols = { 4: ' four', 5: ' five', 6: ' six' }[tabs.length] || '';
  return (
    <>
      <nav className={`nav${cols}`} aria-label={t('मुख्य मेनू')}>
        {tabs.map((tab) =>
          tab === GAMES ? (
            <button
              key={tab.to}
              type="button"
              className={pathname.startsWith('/games') || games ? 'on' : ''}
              aria-haspopup="dialog"
              aria-expanded={games}
              onClick={() => setGames(true)}
            >
              <Icon name={tab.icon} size={26} />
              <span>{t(tab.label)}</span>
            </button>
          ) : (
            <NavLink key={tab.to} to={tab.to} end className={({ isActive }) => (isActive ? 'on' : '')}>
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
