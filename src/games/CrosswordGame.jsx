/* Murli Crossword: 12 fixed levels; progress saved after every letter; a finished level is read-only. */
import { useCallback, useEffect, useState } from 'react';
import {
  clueOf,
  CROSSWORD_SIZES,
  crosswordDoneDays,
  istToday,
  levelState,
  LEVEL_COUNT,
  setCell,
  streakStats,
  tagOf,
  wordCells,
  wrongCells,
} from './logic';
import Icon from '@/components/common/Icon';
import { Choice, Keyboard, SettingsGroup, Sheet } from './parts';

function LevelList({ games, onOpen, toast }) {
  const { doneSet, stats } = games;
  const sk = stats.crossword;
  let firstOpen = 0;
  for (let i = 1; i <= LEVEL_COUNT; i++) {
    if (!doneSet.has(i)) {
      firstOpen = i;
      break;
    }
  }
  return (
    <div>
      <div className="mg-cwhead">
        <span>
          Levels done:{' '}
          <b>
            {doneSet.size}/{LEVEL_COUNT}
          </b>
        </span>
        <span>
          🔥 Streak <b>{sk.current}</b> · Best <b>{sk.best}</b>
        </span>
      </div>
      <div className="mg-lv">
        {CROSSWORD_SIZES.map((p, idx) => {
          const n = idx + 1;
          const st = levelState(n, doneSet);
          const cls = st === 'done' ? ' done' : st === 'locked' ? ' lock' : n === firstOpen ? ' cur' : '';
          return (
            <button
              type="button"
              key={n}
              className={`mg-lvb${cls}`}
              aria-disabled={st === 'locked'}
              aria-label={`Level ${n}${st === 'done' ? ', done' : st === 'locked' ? ', locked' : ''}`}
              onClick={() => (st === 'locked' ? toast(`Finish level ${n - 1} first`) : onOpen(n))}
            >
              {st === 'locked' ? '🔒' : `${st === 'done' ? '✓ ' : ''}${n}`}
              <small>
                {p.rows}×{p.cols} · {p.words} words
              </small>
            </button>
          );
        })}
      </div>
      <p className="mg-note">
        Finish a level to unlock the next one. Play on any day; each day you finish at least one level keeps your
        crossword streak going.
      </p>
    </div>
  );
}

function Play({ games, opened, onBack, onOpen, toast, active, openSettings }) {
  const { typeLetter, reveal, saveGrid, clueLang } = games;
  const m = opened.model;
  const level = m.level;
  const [grid, setGrid] = useState(opened.grid);
  const [fin, setFin] = useState(opened.completed);
  const [reveals, setReveals] = useState(opened.reveals);
  const [wrong, setWrong] = useState(() => new Set());
  const [rev, setRev] = useState(() => new Set());
  const first = m.words[m.order[0]];
  const [sel, setSel] = useState({ r: first.r, c: first.c, dir: first.d });

  const key = (r, c) => `${r},${c}`;
  const at = (g, r, c) => {
    const ch = g[r * m.cols + c];
    return ch === '_' || ch === '#' ? '' : ch;
  };
  const shown = fin ? m.cells.map((row) => row.map((x) => (x ? x.sol : '#')).join('')).join('') : grid;

  const activeWord = () => {
    const cell = m.cells[sel.r][sel.c];
    const i = sel.dir === 'A' ? cell.a : cell.d;
    return i < 0 ? null : m.words[i];
  };
  const aw = activeWord();
  const awCells = aw ? new Set(wordCells(aw).map(([r, c]) => key(r, c))) : new Set();
  const wordOk = (w) => wordCells(w).every(([r, c]) => at(shown, r, c) === m.cells[r][c].sol);

  const clearMarks = (r, c) => {
    setWrong((s) => {
      const n = new Set(s);
      n.delete(key(r, c));
      return n;
    });
    setRev((s) => {
      const n = new Set(s);
      n.delete(key(r, c));
      return n;
    });
  };

  const finish = (res) => {
    if (!res.completed) return;
    setFin(true);
    const days = crosswordDoneDays(games.stats.progress);
    const sk = streakStats([...days, istToday()], istToday()).current;
    toast(`🎉 Level complete! 🔥 ${sk} day streak`);
  };

  const select = (r, c) => {
    const cell = m.cells[r][c];
    if (!cell || fin) return;
    if (r === sel.r && c === sel.c) {
      if (cell.a >= 0 && cell.d >= 0) setSel({ r, c, dir: sel.dir === 'A' ? 'D' : 'A' });
    } else {
      const dir = (sel.dir === 'A' ? cell.a : cell.d) < 0 ? (sel.dir === 'A' ? 'D' : 'A') : sel.dir;
      setSel({ r, c, dir });
    }
  };
  const goWord = (i) => {
    const w = m.words[i];
    setSel({ r: w.r, c: w.c, dir: w.d });
  };
  const step = (delta) => {
    const o = m.order;
    const k = o.indexOf(aw ? aw.i : o[0]);
    goWord(o[(k + delta + o.length) % o.length]);
  };

  const type = useCallback(
    (ch) => {
      if (fin || !aw) return;
      const g = setCell(m, grid, sel.r, sel.c, ch);
      setGrid(g);
      clearMarks(sel.r, sel.c);
      const cs = wordCells(aw);
      const k = cs.findIndex(([r, c]) => r === sel.r && c === sel.c);
      if (k >= 0 && k < cs.length - 1) setSel({ ...sel, r: cs[k + 1][0], c: cs[k + 1][1] });
      finish(typeLetter(m, grid, sel.r, sel.c, ch));
    },
    [fin, aw, m, grid, sel], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const del = useCallback(() => {
    if (fin || !aw) return;
    let { r, c } = sel;
    if (!at(grid, r, c)) {
      const cs = wordCells(aw);
      const k = cs.findIndex(([rr, cc]) => rr === r && cc === c);
      if (k <= 0) return;
      [r, c] = cs[k - 1];
      setSel({ ...sel, r, c });
    }
    const g = setCell(m, grid, r, c, '');
    setGrid(g);
    clearMarks(r, c);
    saveGrid(m, g);
  }, [fin, aw, sel, grid, m]); // eslint-disable-line react-hooks/exhaustive-deps

  const check = () => {
    if (fin) return;
    const bad = wrongCells(m, grid);
    setWrong(new Set(bad.map(([r, c]) => key(r, c))));
    const empty = (grid.match(/_/g) || []).length;
    toast(bad.length ? `${bad.length} wrong letter${bad.length > 1 ? 's' : ''} shown in red` : empty ? 'All letters so far are correct ✓' : 'All correct ✓');
  };

  const doReveal = () => {
    if (fin) return;
    const res = reveal(m, grid, sel.r, sel.c);
    if (res.noChange) {
      toast('This letter is already correct');
      return;
    }
    setGrid(res.grid);
    setReveals((n) => n + 1);
    setWrong((s) => {
      const n = new Set(s);
      n.delete(key(sel.r, sel.c));
      return n;
    });
    setRev((s) => new Set(s).add(key(sel.r, sel.c)));
    finish(res);
  };

  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target?.tagName === 'INPUT') return;
      if (document.querySelector('.mg-ov')) return;
      if (e.key === 'Backspace') del();
      else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') step(1);
      else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') step(-1);
      else if (/^[a-zA-Z]$/.test(e.key)) type(e.key.toUpperCase());
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const cs = Math.max(30, Math.min(50, Math.floor((Math.min(window.innerWidth, 480) - 34) / m.cols) - 3));

  return (
    <div>
      <div className="mg-pbar">
        <button type="button" className="back" onClick={onBack} aria-label="All levels">
          <Icon name="back" size={22} />
        </button>
        <button type="button" className="mg-now cw" onClick={openSettings} aria-label="Crossword settings">
          <span>{clueLang === 'h' ? '📙 Hinglish clues' : '📘 English clues'}</span>
          <span className="g">⚙</span>
        </button>
        <h3>
          Level {level}
          <small>
            {m.rows}×{m.cols}
          </small>
        </h3>
      </div>
      {!fin && aw && (
        <div className="mg-cbar">
          <button type="button" aria-label="Previous clue" onClick={() => step(-1)}>
            ◀
          </button>
          <div className="tx" aria-live="polite">
            <b>
              {aw.num} {aw.d === 'A' ? 'Across' : 'Down'}
            </b>{' '}
            · {clueOf(aw.w, clueLang)}{' '}
            <small>
              ({aw.w.length} · {tagOf(aw.w)})
            </small>
          </div>
          <button type="button" aria-label="Next clue" onClick={() => step(1)}>
            ▶
          </button>
        </div>
      )}
      <div className="mg-grid" style={{ '--cs': `${cs}px`, gridTemplateColumns: `repeat(${m.cols}, ${cs}px)` }}>
        {m.cells.map((row, r) =>
          row.map((cell, c) => {
            if (!cell) return <div key={key(r, c)} className="mg-cc blk" />;
            let cls = 'mg-cc';
            if (fin) cls += ' fin';
            else {
              if (awCells.has(key(r, c))) cls += ' hl';
              if (r === sel.r && c === sel.c) cls += ' sel';
              if (wrong.has(key(r, c))) cls += ' wrong';
              if (rev.has(key(r, c))) cls += ' rev';
            }
            const ch = at(shown, r, c);
            return (
              <button type="button" key={key(r, c)} className={cls} onClick={() => select(r, c)} aria-label={`Row ${r + 1} column ${c + 1}${ch ? `, ${ch}` : ', empty'}`}>
                {cell.num ? <span className="n">{cell.num}</span> : null}
                {ch}
              </button>
            );
          }),
        )}
      </div>
      {!fin && (
        <>
          <div className="mg-pad">
            <div className="mg-acts sm">
              <button type="button" onClick={del} aria-label="Delete letter">
                ⌫ Delete
              </button>
              <button type="button" onClick={check} aria-label="Check letters">
                ✓ Check
              </button>
              <button type="button" onClick={doReveal} aria-label="Reveal letter">
                💡 Reveal
              </button>
            </div>
            <Keyboard onKey={type} />
          </div>
        </>
      )}
      {fin && (
        <div className="mg-res">
          <h3>🎉 Level {level} complete!</h3>
          <div className="nx">{reveals ? `${reveals} letter${reveals > 1 ? 's' : ''} revealed` : 'Solved without any reveal'}</div>
          {level >= LEVEL_COUNT && (
            <div className="nx" style={{ marginTop: 6 }}>
              You finished all levels. Om Shanti 🙏
            </div>
          )}
          <div className="btns">
            {level < LEVEL_COUNT && (
              <button type="button" className="mg-btn2" onClick={() => onOpen(level + 1)}>
                Next level →
              </button>
            )}
            <button type="button" className="mg-btn2 ghost" onClick={onBack}>
              All levels
            </button>
          </div>
        </div>
      )}
      <div className="mg-cl">
        {['A', 'D'].map((d) => (
          <div key={d}>
            <h4>{d === 'A' ? 'Across' : 'Down'}</h4>
            {m.order
              .map((i) => m.words[i])
              .filter((w) => w.d === d)
              .map((w) => (
                <button
                  type="button"
                  key={w.i}
                  className={`mg-cli${aw && aw.i === w.i && !fin ? ' on' : ''}${wordOk(w) ? ' ok' : ''}`}
                  onClick={() => !fin && goWord(w.i)}
                >
                  <b>{w.num}</b>
                  <span>
                    {clueOf(w.w, clueLang)}{' '}
                    <small>
                      ({w.w.length} · {tagOf(w.w)})
                    </small>
                  </span>
                </button>
              ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function CrosswordGame({ games, toast, active, settingsOpen, openSettings, closeSettings }) {
  const [opened, setOpened] = useState(null);
  const open = (n) => {
    const res = games.openLevel(n); // also creates the level's progress row (spec: open_crossword_level)
    if (res.error === 'LOCKED') {
      toast(`Finish level ${n - 1} first`);
      return;
    }
    setOpened(res);
    window.scrollTo(0, 0);
  };
  return (
    <section aria-label="Crossword">
      {opened ? (
        <Play key={opened.model.level} games={games} opened={opened} onBack={() => setOpened(null)} onOpen={open} toast={toast} active={active} openSettings={openSettings} />
      ) : (
        <LevelList games={games} onOpen={open} toast={toast} />
      )}

      {settingsOpen && (
        <Sheet title="⚙ Crossword settings" onClose={closeSettings}>
          <SettingsGroup label="Clue language">
            <Choice icon="📘" title="English clues" sub="Clues written in English" on={games.clueLang === 'e'} onClick={() => games.setClueLang('e')} />
            <Choice icon="📙" title="Hinglish clues" sub="Clues in Hindi, in English letters" on={games.clueLang === 'h'} onClick={() => games.setClueLang('h')} />
          </SettingsGroup>
          <SettingsGroup label="Level">
            <div className="mg-setlv">
              {CROSSWORD_SIZES.map((p, idx) => {
                const n = idx + 1;
                const st = levelState(n, games.doneSet);
                const on = opened && opened.model.level === n;
                return (
                  <button
                    type="button"
                    key={n}
                    className={`${st}${on ? ' on' : ''}`}
                    aria-label={`Level ${n}${st === 'done' ? ', done' : st === 'locked' ? ', locked' : ''}`}
                    aria-pressed={!!on}
                    onClick={() => {
                      if (st === 'locked') {
                        toast(`Finish level ${n - 1} first`);
                        return;
                      }
                      closeSettings();
                      open(n);
                    }}
                  >
                    {st === 'locked' ? '🔒' : st === 'done' ? '✓' : n}
                    <small>{p.rows}×{p.cols}</small>
                  </button>
                );
              })}
            </div>
          </SettingsGroup>
          <div className="mg-setrow">
            {opened && (
              <button type="button" className="mg-btn2 ghost" onClick={() => { closeSettings(); setOpened(null); }}>
                All levels
              </button>
            )}
            <button type="button" className="mg-btn2" onClick={closeSettings}>
              Done
            </button>
          </div>
        </Sheet>
      )}
    </section>
  );
}
