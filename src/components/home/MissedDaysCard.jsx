import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Icon from '@/components/common/Icon';
import { useLang } from '@/context/LanguageContext';
import { fetchDayQuestions } from '@/services/questionsRepo';
import { missedDates } from '@/services/stats';
import { formatLong, parseDateKey } from '@/utils/date';

/**
 * The last 2 days this member missed, when those days have their own questions.
 * A missed day's quiz counts for that day, like the daily quiz.
 * `skip` is the date of the questions on the main card (an earlier day's set when today has none),
 * so the same questions aren't offered twice.
 */
export default function MissedDaysCard({ user, skip }) {
  const { t, cal } = useLang();
  const navigate = useNavigate();
  const wanted = missedDates(user).filter((d) => d !== skip);
  const key = wanted.join(',');
  const [ready, setReady] = useState([]);

  useEffect(() => {
    let live = true;
    const dates = key ? key.split(',') : [];
    Promise.all(dates.map((d) => fetchDayQuestions(d).then((qs) => (qs ? d : null), () => null))).then((list) => {
      if (live) setReady(list.filter(Boolean));
    });
    return () => {
      live = false;
    };
  }, [key]);

  const shown = ready.filter((d) => wanted.includes(d));
  if (!shown.length) return null;

  return (
    <section className="mdays">
      <div className="mdh">
        <span className="mdic">
          <Icon name="calendar" size={22} />
        </span>
        <span>
          <b>{t('छूटा हुआ अभ्यास')}</b>
          {/* the text says 2 days: keep it in step with MISSED_DAYS */}
          <small>{t('पिछले 2 दिनों का अभ्यास अभी कर सकते हैं, अंक उसी दिन में जुड़ेंगे।')}</small>
        </span>
      </div>
      {shown.map((d) => (
        <button key={d} type="button" className="mdrow" onClick={() => navigate(`/quiz?date=${d}`)}>
          <span>{formatLong(parseDateKey(d), cal)}</span>
          <span className="mdgo">
            {t('अभ्यास शुरू करें')}
            <Icon name="back" size={16} />
          </span>
        </button>
      ))}
    </section>
  );
}
