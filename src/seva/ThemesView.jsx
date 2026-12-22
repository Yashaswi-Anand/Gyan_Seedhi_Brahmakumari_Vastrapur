/* Mansa Seva > Themes: pick the picture that fills up with the seva hours. */
import Icon from '@/components/common/Icon';
import { useLang } from '@/context/LanguageContext';
import { SEVA_THEMES, ThemeArt } from './themes';

export default function ThemesView({ seva, toast }) {
  const { t } = useLang();
  const { program, themeId } = seva;
  const forNext = !!program && !!program.completedOn;

  const pick = (id) => {
    if (id === themeId) return;
    seva.selectTheme(id);
    toast(t('थीम सेव हो गई'));
  };

  return (
    <>
      <div className="ms-card ms-intro">
        <h2>{t('थीम चुनें')}</h2>
        <p>
          {forNext
            ? t('आपका कार्यक्रम पूरा हो चुका है। यह थीम आपके अगले कार्यक्रम में लगेगी।')
            : t('जैसे-जैसे सेवा के घंटे जुड़ेंगे, चुनी हुई थीम का चित्र भरता जाएगा।')}
        </p>
      </div>
      <div className="ms-themes" role="radiogroup" aria-label={t('थीम चुनें')}>
        {SEVA_THEMES.map((th) => {
          const on = th.id === themeId;
          return (
            <button type="button" key={th.id} role="radio" aria-checked={on} className={`ms-theme${on ? ' on' : ''}`} onClick={() => pick(th.id)}>
              <span className="ck" aria-hidden="true">
                {on && <Icon name="check" size={15} />}
              </span>
              <span className="ms-theme-art">
                <ThemeArt theme={th.id} percent={100} size={114} label="" />
              </span>
              <b>{t(th.name)}</b>
              <small>{t(th.about)}</small>
            </button>
          );
        })}
      </div>
    </>
  );
}
