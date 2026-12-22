/* "Mansa Seva" tab: a person's sankalp of mansa seva hours.
   Left rail (20%): Progress, Themes, Program. Right side (80%): the chosen section.
   /seva = Progress, /seva/themes, /seva/program. Data: src/seva (phone first, then Firestore). */
import { useCallback, useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import Icon from '@/components/common/Icon';
import TopBar from '@/components/common/TopBar';
import { useApp } from '@/context/AppContext';
import { useLang } from '@/context/LanguageContext';
import ProgramView from '@/seva/ProgramView';
import ProgressView from '@/seva/ProgressView';
import ThemesView from '@/seva/ThemesView';
import { useSeva } from '@/seva/useSeva';

const TABS = [
  { id: 'progress', label: 'प्रगति', icon: 'ring' },
  { id: 'themes', label: 'थीम', icon: 'palette' },
  { id: 'program', label: 'कार्यक्रम', icon: 'calendar' },
];

export default function MansaSevaPage() {
  const { t } = useLang();
  const { user } = useApp();
  const seva = useSeva(user.mobile);
  const { tab: slug } = useParams();
  const navigate = useNavigate();
  const [note, setNote] = useState(null); // { text, tone }
  const timer = useRef(null);

  const toast = useCallback((text, tone = 'ok') => {
    clearTimeout(timer.current);
    setNote({ text, tone });
    timer.current = setTimeout(() => setNote(null), 2600);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);

  // the top bar stays in view while the page scrolls; it gets a shadow once something has scrolled under it
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 4);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const tab = slug || 'progress';
  if (!TABS.some((x) => x.id === tab)) return <Navigate to="/seva" replace />;
  // the three sections are one screen: the phone's back button leaves the module, it does not walk the tabs
  const go = (id) => {
    navigate(id === 'progress' ? '/seva' : `/seva/${id}`, { replace: true });
    window.scrollTo(0, 0);
  };

  return (
    <div className={`ms${scrolled ? ' scrolled' : ''}`}>
      <TopBar title="मनसा सेवा" />
      <div className="ms-body">
        <nav className="ms-rail" aria-label={t('मनसा सेवा')}>
          {TABS.map((x) => (
            <button type="button" key={x.id} className={tab === x.id ? 'on' : ''} aria-current={tab === x.id ? 'page' : undefined} onClick={() => go(x.id)}>
              <Icon name={x.icon} size={24} />
              <span>{t(x.label)}</span>
            </button>
          ))}
        </nav>
        <main className="ms-main">
          {tab === 'progress' && <ProgressView seva={seva} onGo={go} toast={toast} />}
          {tab === 'themes' && <ThemesView seva={seva} toast={toast} />}
          {tab === 'program' && (
            // a new form when the program it shows changes (another phone, or a new program)
            <ProgramView key={`${seva.program?.id || 'none'}-${seva.program?.completedOn || ''}`} seva={seva} onGo={go} toast={toast} />
          )}
          {!seva.synced && <p className="ms-sync">{t('सिंक हो रहा है…')}</p>}
        </main>
      </div>
      {note && (
        <div className={`toast ms-toast ${note.tone}`} role="status">
          {note.text}
        </div>
      )}
    </div>
  );
}
