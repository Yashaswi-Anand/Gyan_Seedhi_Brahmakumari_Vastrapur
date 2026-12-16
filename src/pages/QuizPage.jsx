import { useEffect, useRef, useState } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import AnswerFeedback from '@/components/quiz/AnswerFeedback';
import Lifelines from '@/components/quiz/Lifelines';
import MatchBoard from '@/components/quiz/MatchBoard';
import OptionList from '@/components/quiz/OptionList';
import ProgressLadder from '@/components/quiz/ProgressLadder';
import QuestionCard from '@/components/quiz/QuestionCard';
import QuitSheet from '@/components/quiz/QuitSheet';
import QuizHeader from '@/components/quiz/QuizHeader';
import SelfScoreInput from '@/components/quiz/SelfScoreInput';
import { maxMarks } from '@/constants/config';
import { useApp } from '@/context/AppContext';
import { useLang } from '@/context/LanguageContext';
import { useQuestions } from '@/context/QuestionsContext';
import { buildQuestions } from '@/data/questions';
import { useQuizEngine } from '@/hooks/useQuizEngine';
import { registerQuestionTranslations } from '@/i18n/translate';
import { fetchDayQuestions } from '@/services/questionsRepo';
import { buildResult } from '@/services/scoring';
import { hasPlayedToday, missedDates } from '@/services/stats';
import { formatLong, parseDateKey } from '@/utils/date';

/** Runs today's quiz, or with ?date=YYYY-MM-DD the quiz of a missed day (one of the last 2). */
export default function QuizPage() {
  const [params] = useSearchParams();
  const day = params.get('date');
  return day ? <MissedQuiz date={day} /> : <TodayQuiz />;
}

/** Waits for today's questions, then runs the quiz. */
function TodayQuiz() {
  const { user } = useApp();
  const { status, questions, date } = useQuestions();
  const { t, tq } = useLang();

  if (status === 'loading') return <p className="note" style={{ margin: 16 }}>{t('प्रश्न लोड हो रहे हैं…')}</p>;
  if (!questions.length) return <Navigate to="/" replace />;
  return <Quiz key={date} questions={questions} practice={hasPlayedToday(user)} />;
}

/** A missed day's quiz: only for the last 2 days, once, and its marks go to that day. */
function MissedQuiz({ date }) {
  const { user } = useApp();
  const { t } = useLang();
  // decided once: after the result is saved the day is no longer "missed", but this attempt goes on
  const [allowed] = useState(() => missedDates(user).includes(date));
  const [day, setDay] = useState({ status: 'loading', questions: [] });

  useEffect(() => {
    if (!allowed) return undefined;
    let live = true;
    fetchDayQuestions(date)
      .then((docs) => {
        if (!live) return;
        if (!docs) return setDay({ status: 'none', questions: [] });
        registerQuestionTranslations(docs);
        setDay({ status: 'ready', questions: buildQuestions(docs) });
      })
      .catch(() => live && setDay({ status: 'none', questions: [] }));
    return () => {
      live = false;
    };
  }, [date, allowed]);

  if (!allowed || day.status === 'none') return <Navigate to="/" replace />;
  if (day.status === 'loading') return <p className="note" style={{ margin: 16 }}>{t('प्रश्न लोड हो रहे हैं…')}</p>;
  return <Quiz key={date} questions={day.questions} practice={false} date={date} />;
}

function Quiz({ questions, practice, date }) {
  const { user, addPlay, setLastQuiz } = useApp();
  const { t, tq, cal } = useLang();
  const navigate = useNavigate();
  // Fixed for the whole attempt, even after today's play gets saved or questions change.
  const [setup] = useState(() => ({ qs: questions, practice }));
  const { game, q, quit, question, timeLeft, isLast, actions } = useQuizEngine(setup.qs, setup.practice);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [game.i]);

  const isMatch = question.type === 'match';
  const isSelf = question.type === 'self';
  const canLifeline = !q.done && !isMatch && !isSelf;

  const finish = () => {
    const { play, summary } = buildResult(user, game.qs, game.res, game.practice, date);
    if (play) addPlay(play);
    setLastQuiz({ qs: game.qs, res: game.res, summary });
    navigate('/result', { replace: true });
  };

  // chart question: saving the marks goes straight to the next question (or the result)
  const advance = useRef(false);
  const submitSelf = () => {
    if (q.done || q.sv == null) return;
    advance.current = true;
    actions.lock();
  };
  useEffect(() => {
    if (!advance.current || !q.done) return;
    advance.current = false;
    if (isLast) finish();
    else actions.next();
  }, [q.done]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <>
      <QuizHeader index={game.i} total={game.qs.length} timeLeft={timeLeft} onClose={actions.quitAsk} />
      <ProgressLadder
        total={game.qs.length}
        index={game.i}
        gapAt={game.qs.findIndex((x) => x.type === 'self')}
        marks={maxMarks(question)}
      />

      {date && (
        <p className="note" style={{ margin: '10px 16px 0' }}>
          {t('छूटा हुआ अभ्यास')}: {formatLong(parseDateKey(date), cal)}
        </p>
      )}

      {game.practice && (
        <p className="note" style={{ margin: '10px 16px 0' }}>
          {t('अभ्यास: इस बार अंक नहीं जुड़ेंगे।')}
        </p>
      )}

      <Lifelines
        canFifty={
          game.fifty &&
          canLifeline &&
          question.opts.length > 2 &&
          // at least two wrong options still showing, so one can be removed and one kept
          question.opts.filter((_, k) => k !== question.ans && !q.struck.includes(k)).length >= 2
        }
        canHint={game.hint && canLifeline && !!question.hint}
        onFifty={actions.fifty}
        onHint={actions.hint}
      />

      {/* keyed by question: each new question slides in */}
      <div key={game.i} className="qslide">
      <QuestionCard question={question} />

      {q.hint && (
        <div className="hintbox">
          <b>{t('संकेत:')}</b> {tq(question.hint)}
        </div>
      )}

      {isMatch ? (
        <MatchBoard question={question} state={q} onLeft={actions.matchLeft} onRight={actions.matchRight} />
      ) : isSelf ? (
        <SelfScoreInput question={question} state={q} onChange={actions.selfInput} onSubmit={submitSelf} />
      ) : (
        <OptionList question={question} state={q} onPick={actions.pick} />
      )}

      {q.msg && !q.done && <div className="msg">{t(q.msg)}</div>}

      {!q.done && !isMatch && !isSelf && (
        <div className="lockrow">
          <button className="btn" onClick={actions.lock} disabled={q.sel == null}>
            {t('उत्तर पक्का करें')}
          </button>
        </div>
      )}

      {/* chart: no lock step; the next button saves the marks and moves on */}
      {!q.done && isSelf && (
        <div className="lockrow">
          <button className="btn" onClick={submitSelf} disabled={q.sv == null}>
            {t(isLast ? 'परिणाम देखें' : 'अगला प्रश्न')}
          </button>
        </div>
      )}

      {q.done && (
        <>
          <AnswerFeedback question={question} result={game.res[game.i]} />
          <div className="lockrow">
            <button className="btn" onClick={isLast ? finish : actions.next}>
              {t(isLast ? 'परिणाम देखें' : 'अगला प्रश्न')}
            </button>
          </div>
        </>
      )}
      </div>

      {quit &&<QuitSheet onStay={actions.quitNo} onQuit={() => navigate('/', { replace: true })} />}
    </>
  );
}
