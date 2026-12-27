// Game rules shared by the browser, the Worker and the tests. No DOM, no I/O.

export const ROUNDS = 7;
export const SECONDS_PER_ROUND = 25;
export const METRES_PER_POINT = 10;
export const MAX_POINTS = ROUNDS * 100;

/** Answer rarity, commonest first. */
export const TIERS = [
  { id: 'fresher', label: 'Fresher', points: 10, emoji: '🎒', blurb: 'Everyone says this in Freshers\' Week' },
  { id: 'hack', label: 'Union Hack', points: 15, emoji: '🗳️', blurb: 'Sounded clever. So did everybody else' },
  { id: 'undergrad', label: 'Undergrad', points: 30, emoji: '📚', blurb: 'A solid 2:1' },
  { id: 'dphil', label: 'DPhil', points: 60, emoji: '🔬', blurb: 'Somebody has done the reading' },
  { id: 'tenured', label: 'Tenured', points: 85, emoji: '🎓', blurb: 'Dining rights secured' },
  { id: 'allsouls', label: 'All Souls Alum', points: 100, emoji: '🦆', blurb: 'The Mallard sings for you' },
];

export const TIER_BY_ID = Object.fromEntries(TIERS.map((tier) => [tier.id, tier]));

/** Overall rank for the day, by total points. */
export const RANKS = [
  { min: 0, tier: 'fresher', line: 'Lost your Bod card already.' },
  { min: 151, tier: 'undergrad', line: 'Essay in by the deadline. Just.' },
  { min: 251, tier: 'dphil', line: 'Third year of a niche obsession.' },
  { min: 351, tier: 'tenured', line: 'High Table knows your name.' },
  { min: 450, tier: 'allsouls', line: 'No students. No teaching. Only port.' },
];

export function rankFor(points) {
  const rank = RANKS.findLast((r) => points >= r.min) ?? RANKS[0];
  return TIER_BY_ID[rank.tier];
}

/** Who you can ride for on the college leaderboard. */
export const COLLEGES = [
  'All Souls', 'Balliol', 'Blackfriars', 'Brasenose', 'Campion Hall', 'Christ Church', 'Corpus Christi', 'Exeter',
  'Green Templeton', 'Harris Manchester', 'Hertford', 'Jesus', 'Keble', 'Kellogg', 'Lady Margaret Hall', 'Linacre',
  'Lincoln', 'Magdalen', 'Mansfield', 'Merton', 'New College', 'Nuffield', 'Oriel', 'Pembroke', "Queen's",
  "Regent's Park", 'Reuben', "St Anne's", "St Antony's", "St Catherine's", 'St Cross', 'St Edmund Hall', "St Hilda's",
  "St Hugh's", "St John's", "St Peter's", 'Somerville', 'Trinity', 'University', 'Wadham', 'Wolfson', 'Worcester',
  'Wycliffe Hall', 'Town, not gown',
];

/** Fold case, accents, punctuation and filler words so spelling variants compare equal. */
export function normalise(text) {
  return String(text)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/ł/g, 'l')
    .replace(/ø/g, 'o')
    .replace(/ð/g, 'd')
    .replace(/&/g, ' and ')
    .replace(/['’‘`.]/g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bsaint\b/g, 'st')
    .replace(/\b([a-z]) (?=[a-z]\b)/g, '$1') // "j r r tolkien" -> "jrr tolkien"
    .replace(/^the /, '')
    .trim();
}

/** Every spelling accepted for an answer, normalised. */
function keysFor(answer) {
  const keys = new Set();
  for (const form of [answer.name, ...(answer.aliases ?? [])]) {
    const key = normalise(form);
    if (!key) continue;
    keys.add(key);
    const short = key.replace(/ (college|oxford)$/, '');
    if (short.length > 2) keys.add(short);
  }
  return keys;
}

/** Edit distance where swapping two neighbouring letters costs one. */
export function editDistance(a, b) {
  let prev2 = [];
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], prev2[j - 2] + 1);
      }
    }
    prev2 = prev;
    prev = row;
  }
  return prev[b.length];
}

const autoAcceptLimit = (length) => (length < 5 ? 0 : length < 9 ? 1 : 2);
const suggestLimit = (length) => (length < 4 ? 0 : length < 6 ? 1 : Math.floor(length / 3));

/**
 * Judge a typed answer.
 *   hit     - exact, or close enough to accept as a typo
 *   suggest - further off; ask "did you mean ...?" and accept on confirmation
 *   miss    - not on the list
 */
export function judge(question, input) {
  const typed = normalise(input);
  if (!typed) return { status: 'empty' };
  const trimmed = typed.replace(/ (college|oxford)$/, '');

  let best = null;
  let runnerUp = Infinity;
  for (const answer of question.answers) {
    let distance = Infinity;
    for (const key of keysFor(answer)) {
      if (key === typed || key === trimmed) return { status: 'hit', answer, corrected: false };
      if (Math.abs(key.length - typed.length) > 6) continue;
      distance = Math.min(distance, editDistance(key, typed));
    }
    if (!best || distance < best.distance) {
      runnerUp = best?.distance ?? Infinity;
      best = { answer, distance };
    } else {
      runnerUp = Math.min(runnerUp, distance);
    }
  }

  if (best && best.distance < runnerUp && best.distance <= autoAcceptLimit(typed.length)) {
    return { status: 'hit', answer: best.answer, corrected: true };
  }
  if (best && best.distance <= suggestLimit(typed.length)) {
    return { status: 'suggest', answer: best.answer };
  }
  return { status: 'miss' };
}

/* ---- Daily set ---------------------------------------------------------- */

const LAUNCH_DAY = Date.UTC(2026, 11, 27) / 864e5;

/** Today's date in Oxford as YYYY-MM-DD, so everyone gets the same set. */
export function oxfordDate(now = new Date()) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(now);
}

export function puzzleNumber(date) {
  return Date.parse(`${date}T00:00:00Z`) / 864e5 - LAUNCH_DAY + 1;
}

function seededRandom(seed) {
  let h = 2166136261;
  for (const char of seed) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Choose the day's question ids: least recently used first, ties broken by a
 * shuffle seeded on the date. `lastUsed` maps id -> YYYY-MM-DD.
 */
export function pickDaily(ids, date, lastUsed = {}) {
  const random = seededRandom(date);
  return ids
    .map((id) => ({ id, used: lastUsed[id] ?? '', order: random() }))
    .sort((a, b) => (a.used < b.used ? -1 : a.used > b.used ? 1 : a.order - b.order))
    .slice(0, ROUNDS)
    .sort((a, b) => a.order - b.order)
    .map((entry) => entry.id);
}
