/* Mansa Seva's staircase: a 3D flight of steps that fills with gold as seva hours are added.

   There is one step for each day of the program, and a day's hours fill one step (logic.stairOf).
   A point of light stands on the last full step and climbs as steps fill; the stairs end at a
   landing with a bigger light above it. A long program has far more steps than fit on a phone, so
   only the steps near the light are drawn and the view follows it up.

   It is real CSS 3D: every step is a box with three faces we can see (top, front and near side),
   placed in a scene that is turned a little so the faces show. Sizes are in em, and 1em is a
   twentieth of the scene's width, so it keeps its look at any size (styles: .ms-stair in seva.css). */
import { useEffect, useRef, useState } from 'react';

/* a step, in em: how far it goes forward, how high it rises, how wide the stairs are */
const RUN = 2.6;
const RISE = 1.5;
/* the turn of the scene: the same numbers are in .ms-stair-cam (seva.css) */
const TILT = -22;
const TURN = 32;
/* steps drawn below and above the light */
const BELOW = 4;
const ABOVE = 6;
/* a jump of more steps than this is shown at once, not climbed */
const FAR = 24;

const clamp = (n, lo, hi) => Math.max(lo, Math.min(hi, n));
const at = (x, y) => `translate3d(${x}em, ${y}em, 0)`;
/* turns something back to face the person, whatever the scene's turn */
const FACING = `rotateY(${-TURN}deg) rotateX(${-TILT}deg)`;

/** The scene's width in px, kept up to date, so 1em can be a twentieth of it. */
function useWidth(ref, first) {
  const [width, setWidth] = useState(first);
  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const read = () => el.clientWidth > 0 && setWidth(el.clientWidth);
    read();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

/**
 * `steps` in all, `full` of them filled and `part` (0-1) of the next one.
 * `size` is the widest the scene may be, in px. `live` lets the light climb to its place when the
 * staircase appears, and the scene sway. `caption` is a short line shown in the corner.
 */
export function SevaStair({ steps = 1, full = 0, part = 0, size = 264, live = false, label, caption }) {
  const total = Math.max(1, Math.round(steps));
  const pos = clamp(full + part, 0, total); // steps filled, as one number: 2.5 = two and a half
  const box = useRef(null);
  const width = useWidth(box, size);

  // where the picture is now (`now`) and where its last move began (`from`): steps between the two stay drawn while it moves
  const [view, setView] = useState(() => {
    const start = live ? Math.max(0, pos - 3) : pos;
    return { now: start, from: start };
  });
  useEffect(() => {
    const move = setTimeout(() => {
      setView((v) => {
        if (v.now === pos) return v;
        return { now: pos, from: Math.abs(pos - v.now) > FAR ? pos : v.now };
      });
    }, 60);
    const settle = setTimeout(() => setView((v) => (v.now === pos && v.from === pos ? v : { now: pos, from: pos })), 2600);
    return () => {
      clearTimeout(move);
      clearTimeout(settle);
    };
  }, [pos]);

  const { now, from } = view;
  const stand = Math.floor(now + 1e-9); // full steps: the light stands on the last of them
  const far = Math.abs(now - from);
  const seconds = clamp(0.7 + far * 0.16, 0.7, 2.2);

  // a short staircase is shown whole; on a long one the view follows the light
  const eye = total <= 6 ? total / 2 + 0.3 : clamp(stand + 0.4, 2.2, total - 2);

  const lo = Math.max(0, Math.floor(Math.min(now, from)) - BELOW);
  const hi = Math.min(total - 1, Math.ceil(Math.max(now, from)) + ABOVE);
  const drawn = [];
  for (let i = lo; i <= hi; i += 1) drawn.push(i);

  return (
    <span
      ref={box}
      className={`ms-stair${live ? ' live' : ''}${now >= total ? ' done' : ''}`}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      style={{ maxWidth: size, fontSize: `${width / 20}px`, '--ms-move': `${seconds}s` }}
    >
      <span className="ms-stair-in">
        <span className="ms-stair-cam">
          <span className="ms-stair-run" style={{ transform: at(-eye * RUN, eye * RISE) }}>
            {lo === 0 && (
              <span className="ms-st ground" style={{ transform: at(-4 * RUN, 0) }}>
                <i className="ms-st-top" />
                <i className="ms-st-side" />
              </span>
            )}
            {drawn.map((i) => {
              const fill = clamp(now - i, 0, 1);
              // steps fill one after another, in the order they are climbed
              const wait = clamp(i - from, 0, far) * (seconds / Math.max(far, 1)) * 0.8;
              return (
                <span
                  key={i}
                  className={`ms-st${fill >= 1 ? ' full' : ''}${i === stand && now < total ? ' next' : ''}`}
                  style={{ transform: at(i * RUN, -(i + 1) * RISE), '--f': fill, '--on': fill > 0 ? 1 : 0, '--wait': `${wait.toFixed(2)}s` }}
                >
                  <i className="ms-st-top" />
                  <i className="ms-st-front" />
                  <i className="ms-st-side">
                    <b>{i + 1}</b>
                  </i>
                </span>
              );
            })}
            {hi === total - 1 && (
              <>
                <span className="ms-st landing" style={{ transform: at(total * RUN, -total * RISE) }}>
                  <i className="ms-st-top" />
                  <i className="ms-st-side" />
                </span>
                <span className="ms-stair-goal" style={{ transform: `${at((total + 1.2) * RUN, -total * RISE - 3.6)} ${FACING}` }}>
                  <span />
                </span>
              </>
            )}
            {/* on the last full step; on the landing once every step is full */}
            <span className="ms-stair-soul" style={{ transform: `${at((now >= total ? total + 0.6 : stand - 0.5) * RUN, -stand * RISE - 1.5)} ${FACING}` }}>
              <span />
            </span>
          </span>
        </span>
        {caption && <span className="ms-stair-cap">{caption}</span>}
      </span>
    </span>
  );
}
