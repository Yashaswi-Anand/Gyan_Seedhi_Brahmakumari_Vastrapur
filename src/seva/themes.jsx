/* Mansa Seva themes: the picture that comes to life as seva hours are added.

   Every theme is a Brahma Kumaris picture shown in a gold frame with rounded corners. The part
   not reached yet shows pale and without colour; the colour rises from the bottom with the hours,
   behind a glowing golden wave.

   Where the pictures come from (all are in src/assets/seva/):
     brahma-baba   supplied by the centre
     the others    BK Drive, the picture library of brahmakumaris.com (its page is in `from` below),
                   made smaller to 600 x 900. The diya, kalash and lotus are see-through pictures
                   there, so they were set on a plain coloured background.

   To add a theme, put its picture in src/assets/seva/ and add one entry to SEVA_THEMES (and its
   name and line to the en/gu dictionaries). Nothing else in the app changes: the Themes tab lists
   whatever is here, and <ThemeArt> draws any entry. A theme is:
     img    the picture
     box    [width, height] of the picture in pixels, so all of it shows
     veil   the pale colour the part not reached yet is washed with
     from   where the picture came from (a note for us; the app does not show it) */
import angelUrl from '@/assets/seva/angel.webp';
import brahmaBabaUrl from '@/assets/seva/brahma-baba.webp';
import chakraUrl from '@/assets/seva/chakra.webp';
import deepakUrl from '@/assets/seva/deepak.webp';
import kalashUrl from '@/assets/seva/kalash.webp';
import kalpvrikshUrl from '@/assets/seva/kalpvriksh.webp';
import kamalUrl from '@/assets/seva/kamal.webp';
import seedhiUrl from '@/assets/seva/seedhi.webp';
import shivbabaUrl from '@/assets/seva/shivbaba.webp';
import vishwaUrl from '@/assets/seva/vishwa.webp';

const BKDRIVE = [600, 900];

/* All themes are from Brahma Kumaris gyan. The first one is used until a person chooses. */
export const SEVA_THEMES = [
  {
    id: 'shivbaba',
    name: 'शिवबाबा',
    about: 'ज्योति बिन्दु शिवबाबा से शक्तियों की किरणें',
    veil: '#fdeee0',
    img: shivbabaUrl,
    box: BKDRIVE,
    from: 'bkdrive/shivbaba/gallery/v/339-10-shiv-baba-pictures',
  },
  {
    id: 'brahmababa',
    name: 'ब्रह्मा बाबा',
    about: 'ब्रह्मा बाबा समान सम्पूर्ण और सम्पन्न बनें',
    veil: '#efedfa',
    img: brahmaBabaUrl,
    box: [250, 383],
    from: 'the centre',
  },
  {
    id: 'angel',
    name: 'फ़रिश्ता',
    about: 'फ़रिश्ता बनकर विश्व को शान्ति की किरणें',
    veil: '#f3effa',
    img: angelUrl,
    box: BKDRIVE,
    from: 'bkdrive/graphics/angels/v/369-37-angel-farishta',
  },
  {
    id: 'kalpvriksh',
    name: 'कल्पवृक्ष',
    about: 'कल्पवृक्ष की जड़ों में बैठकर सारे वृक्ष को सकाश',
    veil: '#eef6ea',
    img: kalpvrikshUrl,
    box: BKDRIVE,
    from: 'bkdrive/7-day-courses/kalpa-tree/v/1641-kalpa-vriksha-23',
  },
  {
    id: 'kamal',
    name: 'कमल पुष्प',
    about: 'कमल पुष्प समान न्यारे और प्यारे',
    veil: '#fdeef3',
    img: kamalUrl,
    box: BKDRIVE,
    from: 'bkdrive/graphics/transparent/v/2297-lotus',
  },
  {
    id: 'deepak',
    name: 'जागती ज्योत',
    about: 'जागती ज्योत बनकर सबकी ज्योत जगाएँ',
    veil: '#fbeedd',
    img: deepakUrl,
    box: BKDRIVE,
    from: 'bkdrive/diwali/transparent/v/2373-diya-10',
  },
  {
    id: 'kalash',
    name: 'ज्ञान कलश',
    about: 'ज्ञान अमृत के कलश से सबको तृप्त करें',
    veil: '#fbf3dd',
    img: kalashUrl,
    box: BKDRIVE,
    from: 'bkdrive/shri-krishna-jayanti/gallery/v/293-pooja-kalash',
  },
  {
    id: 'chakra',
    name: 'सृष्टि चक्र',
    about: 'स्वदर्शन चक्रधारी बनकर चक्र को घुमाएँ',
    veil: '#f1eef7',
    img: chakraUrl,
    box: BKDRIVE,
    from: 'bkdrive/7-day-courses/world-cycle/v/1551-srishti-chakra-14',
  },
  {
    id: 'vishwa',
    name: 'विश्व सेवा',
    about: 'विश्व की सर्व आत्माओं को शान्ति की सकाश',
    veil: '#e9f0f9',
    img: vishwaUrl,
    box: BKDRIVE,
    from: 'bkdrive/7-day-courses/three-worlds/v/1727-three-worlds-04',
  },
  {
    id: 'seedhi',
    name: 'ज्ञान सीढ़ी',
    about: 'हर कदम में चढ़ती कला',
    veil: '#fbe9e6',
    img: seedhiUrl,
    box: BKDRIVE,
    from: 'bkdrive/7-day-courses/ladder/v/1598-ladder',
  },
];

export const DEFAULT_THEME = SEVA_THEMES[0].id;

/** The theme with this id; the first theme when the id is unknown (a theme removed later, or none chosen). */
export const themeOf = (id) => SEVA_THEMES.find((t) => t.id === id) || SEVA_THEMES[0];

/* the wave on the edge of the colour: drawn 600 wide for a picture 200 wide, so it can drift sideways */
const CURVE = `M-100 11.5 ${'q25 -7 50 0 t50 0 '.repeat(8)}`;
/* places along the wave where a sparkle twinkles: [left %, lift in em, delay in s] */
const SPARKLES = [[9, 0.5, 0], [27, 1.5, 1.3], [48, 0.3, 0.6], [68, 1.4, 1.9], [88, 0.6, 1]];
/* light rising through the coloured part: [left %, delay in s, seconds for one rise] */
const MOTES = [[16, 0, 3.6], [39, 1.4, 4.4], [61, 0.6, 3.9], [83, 2.2, 4.8]];

/**
 * A theme's picture in its frame, in colour from the bottom up to `percent` (0-100).
 * `size` is the widest it may be; a tall picture is made narrower so it is never more than 1.5 times `size` high.
 * `live` lets the wave drift, the sparkles twinkle and the level glide when the percentage changes.
 */
export function ThemeArt({ theme, percent = 0, size = 180, live = false, label }) {
  const th = themeOf(theme);
  const [w, h] = th.box;
  const width = Math.round(w * Math.min(size / w, (size * 1.5) / h));
  const p = Math.max(0, Math.min(100, Number(percent) || 0));
  const filling = p > 0 && p < 100;
  return (
    <span
      className={`ms-art${live ? ' live' : ''}`}
      role={label ? 'img' : undefined}
      aria-label={label || undefined}
      aria-hidden={label ? undefined : true}
      // 1em is a twentieth of the picture's width, so the frame, wave and sparkles keep their look at any size
      style={{ width, fontSize: `${width / 20}px`, '--ms-fill': `${p}%`, '--ms-veil': th.veil }}
    >
      <span className="ms-art-in">
        <span className="ms-art-sp" style={{ paddingTop: `${(h / w) * 100}%` }} />
        <img className="ms-art-pale" src={th.img} alt="" draggable={false} />
        <img className="ms-art-colour" src={th.img} alt="" draggable={false} />
        {filling && (
          <span className="ms-art-edge">
            <svg viewBox="0 0 600 24" aria-hidden="true">
              <defs>
                <linearGradient id="ms-art-light" x1="0" y1="0" x2="0" y2="1">
                  <stop offset=".3" stopColor="#fff" stopOpacity=".55" />
                  <stop offset="1" stopColor="#fff" stopOpacity="0" />
                </linearGradient>
              </defs>
              <g className="ms-art-wave">
                <path d={`${CURVE}V24 H-100 Z`} fill="url(#ms-art-light)" />
                <path d={`${CURVE}V7.5 H-100 Z`} fill={th.veil} />
                <path d={CURVE} fill="none" stroke="#ffd766" strokeWidth="5.5" opacity=".4" />
                <path d={CURVE} fill="none" stroke="#fff6d2" strokeWidth="1.7" />
              </g>
            </svg>
            {SPARKLES.map(([left, lift, delay]) => (
              <i key={left} style={{ left: `${left}%`, bottom: `${lift}em`, animationDelay: `${delay}s` }} />
            ))}
          </span>
        )}
        {live &&
          filling &&
          MOTES.map(([left, delay, secs]) => <b key={left} style={{ left: `${left}%`, animationDelay: `${delay}s`, animationDuration: `${secs}s` }} />)}
      </span>
    </span>
  );
}
