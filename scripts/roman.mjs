/* A Hindi (Devanagari) word in Roman letters, the ways people usually type it in Hinglish:
   romanForms('प्यार') -> ['PYAAR', 'PYAR'], romanForms('देवता') -> ['DEVTAA', 'DEVTA'].
   Used only by scripts/build-murli-words.mjs. */

const CONS = {
  क: ['k'], ख: ['kh'], ग: ['g'], घ: ['gh'], ङ: ['n'],
  च: ['ch'], छ: ['chh', 'ch'], ज: ['j'], झ: ['jh'], ञ: ['n'],
  ट: ['t'], ठ: ['th'], ड: ['d'], ढ: ['dh'], ण: ['n'],
  त: ['t'], थ: ['th'], द: ['d'], ध: ['dh'], न: ['n'],
  प: ['p'], फ: ['ph', 'f'], ब: ['b'], भ: ['bh'], म: ['m'],
  य: ['y'], र: ['r'], ल: ['l'], ळ: ['l'], व: ['v', 'w'],
  श: ['sh'], ष: ['sh'], स: ['s'], ह: ['h'],
};
// with a nukta (written as one character or as letter + ़)
const NUKTA = { क: ['k'], ख: ['kh'], ग: ['g'], ज: ['z', 'j'], ड: ['r', 'd'], ढ: ['rh', 'dh'], फ: ['f'], य: ['y'] };
// U+0958-U+095F: क़ ख़ ग़ ज़ ड़ ढ़ फ़ य़ as single characters
const PRECOMPOSED = ['क', 'ख', 'ग', 'ज', 'ड', 'ढ', 'फ', 'य'];
const VOWELS = {
  अ: ['a'], आ: ['aa', 'a'], इ: ['i'], ई: ['ee', 'i'], उ: ['u'], ऊ: ['oo', 'u'], ऋ: ['ri'],
  ए: ['e'], ऐ: ['ai'], ओ: ['o'], औ: ['au'], ऑ: ['o'],
};
const MATRAS = {
  'ा': ['aa', 'a'], 'ि': ['i'], 'ी': ['ee', 'i'], 'ु': ['u'], 'ू': ['oo', 'u'], 'ृ': ['ri'],
  'े': ['e'], 'ै': ['ai'], 'ो': ['o'], 'ौ': ['au'], 'ॉ': ['o'],
};
const HALANT = '्';
const INHERENT = 'A'; // the "a" every consonant has unless a matra or halant follows

/** Syllables of a word: { c: consonant forms, v: vowel forms | INHERENT | null (halant), nasal, h } */
function parse(word) {
  const s = word
    .replace(/[\u0958-\u095F]/g, (ch) => PRECOMPOSED[ch.charCodeAt(0) - 0x958] + '\u093C')
    .replace(/\u091C\u094D\u091E/g, 'ॹ'); // ज्ञ
  const out = [];
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    const last = out[out.length - 1];
    if (ch === 'ॹ') out.push({ c: ['gy'], v: INHERENT });
    else if (CONS[ch]) {
      const nukta = s[i + 1] === '़' && NUKTA[ch];
      out.push({ c: nukta || CONS[ch], v: INHERENT });
      if (nukta) i++;
    } else if (VOWELS[ch]) out.push({ c: [''], v: VOWELS[ch] });
    else if (MATRAS[ch] && last) last.v = MATRAS[ch];
    else if (ch === HALANT && last) last.v = null;
    else if ((ch === 'ं' || ch === 'ँ') && last) last.nasal = ch === 'ं' ? 'anusvara' : ['n', ''];
    else if ((ch === 'ः' || ch === ':') && last) last.h = true; // दु:ख / दुःख
    else if (ch !== '़') return null; // a sign we don't spell (numbers, punctuation inside the word)
  }
  return out;
}

const hasVowel = (syl) => syl && syl.v !== null;

/** Roman spellings of a Devanagari word, upper case, at most 64. */
export function romanForms(word) {
  const syl = parse(word);
  if (!syl || !syl.length) return [];
  // Hindi drops the inherent "a" at the end of a word (नरक = narak) and between a vowel and a
  // consonant+vowel (देवता = devta, करना = karna); after a final cluster both are written (स्वर्ग = swarg/swarga)
  const n = syl.length;
  const parts = syl.map((x, i) => {
    let v = x.v;
    if (v === INHERENT) {
      if (i === n - 1) v = n === 1 ? ['a'] : syl[i - 1].v === null ? ['', 'a'] : [''];
      else {
        const prevVowel = i > 0 && hasVowel(syl[i - 1]);
        const next = syl[i + 1];
        const nextHasVowel = next.c[0] !== '' && (next.v === INHERENT ? i + 1 !== n - 1 : next.v !== null);
        v = prevVowel && nextHasVowel && !x.nasal ? [''] : ['a'];
      }
    } else if (v === null) v = [''];
    const forms = [];
    // ं is "m" before p/b/m (सम्बन्ध = sambandh, संबंध), else "n" (संगम = sangam)
    const nasal = x.nasal === 'anusvara' ? (/^[pbm]/.test(syl[i + 1]?.c[0] || '') ? ['m', 'n'] : ['n']) : x.nasal;
    for (const c of x.c) for (const vv of v) for (const nn of nasal || ['']) for (const h of x.h ? ['', 'h'] : ['']) forms.push(c + vv + nn + h);
    return forms;
  });
  let words = [''];
  for (const p of parts) {
    const next = [];
    for (const w of words) for (const f of p) next.push(w + f);
    words = next.slice(0, 64);
  }
  return [...new Set(words.map((w) => w.toUpperCase()).filter((w) => /^[A-Z]+$/.test(w)))];
}
