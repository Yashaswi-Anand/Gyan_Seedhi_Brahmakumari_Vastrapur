import { useLocation, useNavigate } from 'react-router-dom';
import { useApp } from '@/context/AppContext';
import { useLang } from '@/context/LanguageContext';
import Avatar from './Avatar';

/** The person's round photo at the top right of a screen: opens "My profile" (it used to be a bottom tab). */
export default function ProfileButton() {
  const { user } = useApp();
  const { t, tn } = useLang();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  if (!user) return null;
  const on = pathname === '/profile';
  return (
    <button
      type="button"
      className={`profbtn${on ? ' on' : ''}`}
      aria-label={t('मेरी प्रोफ़ाइल')}
      aria-current={on ? 'page' : undefined}
      onClick={() => !on && navigate('/profile')}
    >
      <Avatar photo={user.photo} name={tn(user.name)} size={36} />
    </button>
  );
}
