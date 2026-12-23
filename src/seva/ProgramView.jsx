/* Mansa Seva > Program: name, start date, total hours and daily hours of the sankalp.
   The end date is worked out from them and shown as you type. */
import { useMemo, useState } from 'react';
import ConfirmDialog from '@/components/common/ConfirmDialog';
import DateField from '@/components/common/DateField';
import Icon from '@/components/common/Icon';
import { useLang } from '@/context/LanguageContext';
import { formatDateKey } from '@/utils/date';
import { DEFAULT_DAILY_HOURS, expectedEndDate, formatHours, isDateKey, NAME_MAX, parseHours, programDays } from './logic';

/** Messages for the checks in logic.checkProgram, per field. */
const ERRORS = {
  name: { REQUIRED: 'कार्यक्रम का नाम लिखें', TOO_LONG: 'नाम छोटा रखें' },
  start: { BAD_DATE: 'सही तारीख़ चुनें', AFTER_ENTRY: 'इस तारीख़ से पहले के घंटे जुड़ चुके हैं' },
  total: {
    REQUIRED: 'कुल घंटे लिखें',
    BAD_HOURS: 'घंटे शून्य से ज़्यादा लिखें, जैसे 1 या 1.5',
    TOO_MANY: 'कुल घंटे बहुत ज़्यादा हैं',
    BELOW_DONE: 'कुल घंटे पूरे हो चुके घंटों से ज़्यादा रखें',
  },
  daily: {
    REQUIRED: 'रोज़ के घंटे लिखें',
    BAD_HOURS: 'घंटे शून्य से ज़्यादा लिखें, जैसे 1 या 1.5',
    OVER_DAY: 'रोज़ के घंटे 24 से ज़्यादा नहीं हो सकते',
  },
};

const blank = (today) => ({ name: '', start: today, total: '', daily: String(DEFAULT_DAILY_HOURS) });
const fromProgram = (p) => ({ name: p.name, start: p.start, total: formatHours(p.total), daily: formatHours(p.daily) });

export default function ProgramView({ seva, onGo, toast }) {
  const { t, cal } = useLang();
  const { program, progress, today } = seva;
  const running = program && !program.completedOn ? program : null;
  // a running program is changed here; "new" starts another one beside it
  const [asNew, setAsNew] = useState(false);
  const editing = running && !asNew;
  const [form, setForm] = useState(() => (running ? fromProgram(running) : blank(today)));
  const [errors, setErrors] = useState({});
  const [askNew, setAskNew] = useState(false);
  const [askDelete, setAskDelete] = useState(false);

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  // end date, as soon as the three values make sense
  const plan = useMemo(() => {
    const total = parseHours(form.total);
    const daily = parseHours(form.daily);
    if (!isDateKey(form.start) || total == null || daily == null) return null;
    return { days: programDays(total, daily), end: expectedEndDate(form.start, total, daily) };
  }, [form.start, form.total, form.daily]);

  const save = (e) => {
    e.preventDefault();
    const res = seva.saveProgram(form, { asNew });
    if (!res.ok) {
      setErrors(res.errors);
      toast(t('कृपया लाल निशान वाली जानकारी ठीक करें'), 'bad');
      return;
    }
    setErrors({});
    setAsNew(false);
    toast(t(res.created ? 'कार्यक्रम सेव हो गया' : 'बदलाव सेव हो गए'));
    if (res.created) onGo('progress');
  };

  const err = (k) =>
    errors[k] && (
      <small className="ms-err" role="alert">
        {t(ERRORS[k][errors[k]] || 'सही जानकारी लिखें')}
      </small>
    );

  return (
    <>
      <form className="ms-card ms-form" onSubmit={save} noValidate>
        <h2>{editing ? t('कार्यक्रम बदलें') : t('नया कार्यक्रम')}</h2>
        {editing && (
          <p className="ms-sub">
            {t('पूरे हुए')}: {formatHours(progress.done)} {t('घंटे')}
          </p>
        )}

        <label className="ms-field">
          <span>{t('कार्यक्रम का नाम')}</span>
          <input
            type="text"
            value={form.name}
            maxLength={NAME_MAX}
            placeholder={t('जैसे: विश्व शान्ति के लिए सकाश')}
            aria-invalid={!!errors.name}
            onChange={set('name')}
          />
          {err('name')}
        </label>

        <label className="ms-field">
          <span>{t('शुरू होने की तारीख़')}</span>
          <DateField value={form.start} onChange={set('start')} />
          {err('start')}
        </label>

        <div className="ms-two">
          <label className="ms-field">
            <span>{t('कुल घंटे')}</span>
            <input type="text" inputMode="decimal" autoComplete="off" value={form.total} placeholder="100" aria-invalid={!!errors.total} onChange={set('total')} />
            {err('total')}
          </label>
          <label className="ms-field">
            <span>{t('रोज़ के घंटे')}</span>
            <input type="text" inputMode="decimal" autoComplete="off" value={form.daily} placeholder="2" aria-invalid={!!errors.daily} onChange={set('daily')} />
            {err('daily')}
          </label>
        </div>

        <div className={`ms-end${plan ? '' : ' wait'}`} aria-live="polite">
          <span>{t('समाप्ति की तारीख़')}</span>
          {plan ? (
            <>
              <b>{formatDateKey(plan.end, cal)}</b>
              <small>
                {plan.days} {t('दिन की सेवा')}
              </small>
            </>
          ) : (
            <small>{t('तारीख़ और घंटे लिखने पर अपने आप निकलेगी')}</small>
          )}
        </div>

        <button type="submit" className="ms-btn">
          {editing ? t('बदलाव सेव करें') : t('कार्यक्रम सेव करें')}
        </button>
        {asNew && (
          <button
            type="button"
            className="ms-btn ghost"
            onClick={() => {
              setAsNew(false);
              setForm(fromProgram(running));
              setErrors({});
            }}
          >
            {t('रद्द करें')}
          </button>
        )}
      </form>

      {editing && (
        <div className="ms-acts">
          <button type="button" className="new" onClick={() => setAskNew(true)}>
            <i><Icon name="plus" size={20} /></i>
            <span>{t('नया कार्यक्रम शुरू करें')}</span>
          </button>
          <button type="button" className="del" onClick={() => setAskDelete(true)}>
            <i><Icon name="trash" size={19} /></i>
            <span>{t('कार्यक्रम हटाएँ')}</span>
          </button>
        </div>
      )}
      {askDelete && (
        <ConfirmDialog
          title="यह कार्यक्रम हटाएँ?"
          message={`${running.name} · ${formatHours(progress.done)} ${t('घंटे')} — ${t('कार्यक्रम और इसमें जोड़े गए सभी घंटे हट जाएँगे। यह वापस नहीं आएगा।')}`}
          confirmLabel="हाँ, हटाएँ"
          onCancel={() => setAskDelete(false)}
          onConfirm={() => {
            setAskDelete(false);
            if (seva.removeProgram()) {
              toast(t('कार्यक्रम हटा दिया गया'));
              onGo('progress');
            }
          }}
        />
      )}
      {askNew && (
        <ConfirmDialog
          title="नया कार्यक्रम शुरू करें?"
          message={t('अभी का कार्यक्रम अधूरा रहेगा और पुराने कार्यक्रमों में दिखेगा।')}
          confirmLabel="हाँ, नया शुरू करें"
          tone="plain"
          onCancel={() => setAskNew(false)}
          onConfirm={() => {
            setAskNew(false);
            setAsNew(true);
            setForm(blank(today));
            setErrors({});
          }}
        />
      )}
    </>
  );
}
