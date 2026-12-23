/* Mansa Seva > Progress: the program's staircase filling up, its numbers, "Add seva hours",
   the date-wise history and the earlier programs. */
import { useEffect, useRef, useState } from 'react';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import DateField from '@/components/common/DateField';
import Icon from '@/components/common/Icon';
import { useLang } from '@/context/LanguageContext';
import { formatDateKey } from '@/utils/date';
import Celebration from './Celebration';
import { formatHours, formatPercent, stairOf } from './logic';
import { SevaStair, SevaStairScreen } from './SevaStair';

/** Messages for the checks in logic.checkEntry. */
const ENTRY_ERRORS = {
  NO_PROGRAM: 'पहले कार्यक्रम बनाएँ',
  COMPLETED: 'यह कार्यक्रम पूरा हो चुका है',
  BAD_DATE: 'सही तारीख़ चुनें',
  FUTURE_DATE: 'आगे की तारीख़ नहीं चुन सकते',
  BEFORE_START: 'यह तारीख़ कार्यक्रम शुरू होने से पहले की है',
  BAD_HOURS: 'घंटे शून्य से ज़्यादा लिखें, जैसे 1 या 1.5',
  OVER_DAY: 'एक दिन में 24 घंटे से ज़्यादा नहीं हो सकते',
  DUPLICATE: 'यह एंट्री अभी-अभी जुड़ चुकी है',
};

const QUICK = ['0.5', '1', '1.5', '2', '3'];

/** Bottom sheet: pick a date, type the hours, save. */
function AddHoursSheet({ seva, onClose, onSaved }) {
  const { t } = useLang();
  const { program, progress, today } = seva;
  const [date, setDate] = useState(today);
  const [hours, setHours] = useState('');
  const [error, setError] = useState('');
  const input = useRef(null);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    input.current?.focus();
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const save = (e) => {
    e.preventDefault();
    const res = seva.addHours({ date, hours });
    if (res.ok) {
      onSaved(res);
      return;
    }
    setError(
      res.error === 'OVER_TARGET'
        ? `${t('लक्ष्य में अब सिर्फ़')} ${formatHours(res.left)} ${t('घंटे बाकी हैं')}`
        : t(ENTRY_ERRORS[res.error] || 'सेव नहीं हो पाया। फिर कोशिश करें'),
    );
  };

  return (
    <div className="sheet ms-sheet" role="dialog" aria-modal="true" aria-label={t('सेवा के घंटे जोड़ें')} onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form onSubmit={save} noValidate>
        <h3>{t('सेवा के घंटे जोड़ें')}</h3>
        <p className="ms-sub">
          {program.name} · {t('बाकी')} {formatHours(progress.remaining)} {t('घंटे')}
        </p>
        <label className="ms-field">
          <span>{t('तारीख़')}</span>
          <DateField
            value={date}
            min={program.start}
            max={today}
            onChange={(e) => {
              setDate(e.target.value);
              setError('');
            }}
          />
        </label>
        <label className="ms-field">
          <span>{t('घंटे')}</span>
          <input
            ref={input}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            placeholder="1.5"
            value={hours}
            aria-invalid={!!error}
            onChange={(e) => {
              setHours(e.target.value);
              setError('');
            }}
          />
        </label>
        <div className="ms-quick" role="group" aria-label={t('घंटे')}>
          {QUICK.map((q) => (
            <button type="button" key={q} className={hours === q ? 'on' : ''} onClick={() => { setHours(q); setError(''); }}>
              {q}
            </button>
          ))}
        </div>
        {error && (
          <p className="ms-err" role="alert">
            {error}
          </p>
        )}
        <button type="submit" className="ms-btn">
          {t('सेव करें')}
        </button>
        <button type="button" className="ms-btn ghost" onClick={onClose}>
          {t('रद्द करें')}
        </button>
      </form>
    </div>
  );
}

export default function ProgressView({ seva, onGo, toast }) {
  const { t, cal } = useLang();
  const { program, progress, history, earlier } = seva;
  const [adding, setAdding] = useState(false);
  const [celebrate, setCelebrate] = useState(null); // { program, hours }
  const [removing, setRemoving] = useState(null); // entry
  const [wide, setWide] = useState(false); // the staircase on the whole screen

  if (!program) {
    return (
      <div className="ms-card ms-empty">
        <SevaStair steps={7} full={2} part={0.5} size={150} />
        <h2>{t('अपना मनसा सेवा संकल्प शुरू करें')}</h2>
        <p>{t('कार्यक्रम बनाएँ और रोज़ के घंटे जोड़ते जाएँ।')}</p>
        <button type="button" className="ms-btn" onClick={() => onGo('program')}>
          {t('कार्यक्रम बनाएँ')}
        </button>
      </div>
    );
  }

  const done = progress.completed;
  const pct = formatPercent(progress.percent);
  const stair = stairOf(program, progress.done);
  const stepsLine = `${stair.full} / ${stair.steps} ${t('सीढ़ियाँ')}`;

  return (
    <>
      <section className={`ms-card ms-hero${done ? ' done' : ''}`} aria-label={t('प्रगति')}>
        <h2>{program.name}</h2>
        <div
          className="ms-meter"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(progress.percent)}
          aria-label={t('प्रगति')}
        >
          <SevaStair {...stair} size={300} live turn label={stepsLine} caption={stepsLine} onExpand={() => setWide(true)} expandLabel={t('पूरी स्क्रीन पर देखें')} />
          <div className="ms-pct">
            <b>{pct}%</b>
            <span>
              {formatHours(progress.done)} / {formatHours(progress.total)} {t('घंटे')}
            </span>
          </div>
        </div>
        {done ? (
          <>
            <p className="ms-donemsg">🌸 {t('संकल्प पूरा हुआ')} 🌸</p>
            <button type="button" className="ms-btn" onClick={() => setCelebrate({ program, hours: progress.done })}>
              {t('उत्सव फिर देखें')}
            </button>
            <button type="button" className="ms-btn ghost" onClick={() => onGo('program')}>
              {t('नया कार्यक्रम शुरू करें')}
            </button>
          </>
        ) : (
          <button type="button" className="ms-btn big" onClick={() => setAdding(true)}>
            + {t('सेवा के घंटे जोड़ें')}
          </button>
        )}
      </section>

      <section className="ms-stats" aria-label={t('कार्यक्रम का विवरण')}>
        <div className="gold">
          <i><Icon name="target" size={17} /></i>
          <span>{t('कुल लक्ष्य')}</span>
          <b>
            {formatHours(progress.total)} <small>{t('घंटे')}</small>
          </b>
        </div>
        <div className="good">
          <i><Icon name="check" size={17} /></i>
          <span>{t('पूरे हुए')}</span>
          <b>
            {formatHours(progress.done)} <small>{t('घंटे')}</small>
          </b>
        </div>
        <div className="violet">
          <i><Icon name="clock" size={17} /></i>
          <span>{t('बाकी')}</span>
          <b>
            {formatHours(progress.remaining)} <small>{t('घंटे')}</small>
          </b>
        </div>
        <div>
          <i><Icon name="ring" size={17} /></i>
          <span>{t('पूरा हुआ')}</span>
          <b>{pct}%</b>
          <em className="ms-bar"><em style={{ width: `${Math.min(100, progress.percent)}%` }} /></em>
        </div>
        <div className="blue">
          <i><Icon name="calendar" size={17} /></i>
          <span>{t('शुरू')}</span>
          <b className="d">{formatDateKey(program.start, cal)}</b>
        </div>
        <div className="blue">
          <i><Icon name="flag" size={17} /></i>
          <span>{done ? t('पूरा होने की तारीख़') : t('अनुमानित समाप्ति')}</span>
          <b className="d">{formatDateKey(done && program.completedOn ? program.completedOn : progress.end, cal)}</b>
        </div>
        {!done && (
          <>
            <div className="gold">
              <i><Icon name="sun" size={17} /></i>
              <span>{t('आज के घंटे')}</span>
              <b>
                {formatHours(progress.today)} <small>/ {formatHours(program.daily)}</small>
              </b>
            </div>
            <div className="violet">
              <i><Icon name="calendar" size={17} /></i>
              <span>{t('बचे हुए दिन')}</span>
              <b>{progress.daysLeft}</b>
            </div>
          </>
        )}
      </section>

      <section className="ms-card" aria-label={t('तारीख़ के अनुसार सेवा')}>
        <h3>{t('तारीख़ के अनुसार सेवा')}</h3>
        {history.length === 0 ? (
          <p className="ms-sub">{t('अभी कोई घंटे नहीं जुड़े। ऊपर के बटन से जोड़ें।')}</p>
        ) : (
          <ul className="ms-hist">
            {history.map((day) => (
              <li key={day.date}>
                <div className="row">
                  <span>{formatDateKey(day.date, cal)}</span>
                  <b>
                    {formatHours(day.total)} {t('घंटे')}
                  </b>
                </div>
                <div className="items">
                  {day.items.map((e) => (
                    <span key={e.id} className="ms-entry">
                      {formatHours(e.hours)}
                      {!done && (
                        <button type="button" aria-label={`${t('हटाएँ')}: ${formatHours(e.hours)} ${t('घंटे')}`} onClick={() => setRemoving(e)}>
                          <Icon name="close" size={14} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {earlier.length > 0 && (
        <section className="ms-card" aria-label={t('पुराने कार्यक्रम')}>
          <h3>{t('पुराने कार्यक्रम')}</h3>
          <ul className="ms-old">
            {earlier.map(({ program: p, progress: pr }) => (
              <li key={p.id}>
                <div>
                  <b>{p.name}</b>
                  <span>
                    {formatHours(pr.done)} / {formatHours(pr.total)} {t('घंटे')} ·{' '}
                    {pr.completed ? `${t('पूरा')} ${p.completedOn ? formatDateKey(p.completedOn, cal) : ''}` : t('अधूरा')}
                  </span>
                </div>
                {pr.completed && (
                  <button type="button" className="ms-mini" onClick={() => setCelebrate({ program: p, hours: pr.done })}>
                    🌸 {t('उत्सव देखें')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {adding && (
        <AddHoursSheet
          seva={seva}
          onClose={() => setAdding(false)}
          onSaved={(res) => {
            setAdding(false);
            if (res.completedNow) setCelebrate({ program: { ...program, completedOn: seva.today }, hours: progress.total });
            else toast(t('सेवा के घंटे जुड़ गए'));
          }}
        />
      )}
      {removing && (
        <ConfirmDialog
          title="यह एंट्री हटाएँ?"
          message={`${formatDateKey(removing.date, cal)} · ${formatHours(removing.hours)} ${t('घंटे')}`}
          confirmLabel="हटाएँ"
          onCancel={() => setRemoving(null)}
          onConfirm={() => {
            seva.removeEntry(removing.id);
            setRemoving(null);
            toast(t('एंट्री हट गई'));
          }}
        />
      )}
      {wide && <SevaStairScreen stair={stair} title={program.name} caption={stepsLine} onClose={() => setWide(false)} />}
      {celebrate && <Celebration program={celebrate.program} hours={celebrate.hours} onClose={() => setCelebrate(null)} />}
    </>
  );
}
