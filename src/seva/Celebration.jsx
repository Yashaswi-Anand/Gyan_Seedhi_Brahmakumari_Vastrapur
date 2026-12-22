/* Mansa Seva: the congratulations screen for a completed program, with falling flowers.
   Shown once when the last hours are added, and again from "View celebration". */
import { useEffect, useRef } from 'react';
import { useLang } from '@/context/LanguageContext';
import { formatDateKey } from '@/utils/date';
import { formatHours } from './logic';
import { ThemeArt, themeOf } from './themes';

const FLOWERS = ['🌸', '🌺', '🌼', '🌸', '💮', '🌷'];
/* 24 flowers with fixed places and speeds (no random numbers, so nothing jumps when React redraws) */
const PETALS = Array.from({ length: 24 }, (_, i) => ({
  flower: FLOWERS[i % FLOWERS.length],
  left: (i * 37 + 11) % 100,
  size: 16 + ((i * 7) % 16),
  fall: 6 + ((i * 5) % 6),
  delay: -((i * 13) % 90) / 10,
  sway: i % 2 ? 1 : -1,
}));

export default function Celebration({ program, hours, onClose }) {
  const { t, cal } = useLang();
  const btn = useRef(null);
  const theme = themeOf(program.theme);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    btn.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="ms-cele" role="dialog" aria-modal="true" aria-label={t('बधाई हो!')}>
      <div className="ms-petals" aria-hidden="true">
        {PETALS.map((p, i) => (
          <span
            key={i}
            style={{
              left: `${p.left}%`,
              fontSize: p.size,
              animationDuration: `${p.fall}s`,
              animationDelay: `${p.delay}s`,
              '--sway': p.sway,
            }}
          >
            {p.flower}
          </span>
        ))}
      </div>
      <div className="ms-cele-card">
        <div className="ms-cele-art">
          <ThemeArt theme={theme.id} percent={100} size={150} live label={t(theme.name)} />
        </div>
        <h2>🌸 {t('बधाई हो!')} 🌸</h2>
        <p className="ms-cele-msg">{t('आपने अपना मनसा सेवा संकल्प सफलतापूर्वक पूरा किया!')}</p>
        <dl>
          <div>
            <dt>{t('कार्यक्रम')}</dt>
            <dd>{program.name}</dd>
          </div>
          <div>
            <dt>{t('थीम')}</dt>
            <dd>{t(theme.name)}</dd>
          </div>
          <div>
            <dt>{t('पूरे हुए')}</dt>
            <dd>
              {formatHours(hours)} {t('घंटे')}
            </dd>
          </div>
          {program.completedOn && (
            <div>
              <dt>{t('पूरा होने की तारीख़')}</dt>
              <dd>{formatDateKey(program.completedOn, cal)}</dd>
            </div>
          )}
        </dl>
        <button type="button" className="ms-btn" onClick={onClose} ref={btn}>
          {t('ओम शान्ति')} 🙏
        </button>
      </div>
    </div>
  );
}
