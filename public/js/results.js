import { METRES_PER_POINT, MAX_POINTS, RANKS, TIER_BY_ID, COLLEGES, rankFor } from './engine.js';
import { tierIcon } from './icons.js';
import { api } from './api.js';
import { store } from './store.js';

const $ = (id) => document.getElementById(id);

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function svg(tag, attributes, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
}

export function shareText(daily, rounds, points) {
  return [
    `Oxillion #${daily.number} 🛴 ${points}/${MAX_POINTS}`,
    rounds.map((r) => TIER_BY_ID[r.tier]?.emoji ?? '🪫').join(''),
    `Rode ${(points * METRES_PER_POINT).toLocaleString('en-GB')}m · ${rankFor(points).label}`,
    location.protocol.startsWith('http') ? location.origin : '',
  ].filter(Boolean).join('\n');
}

export function renderResults({ daily, ride, points, best, save }) {
  const rank = rankFor(points);
  $('result-number').textContent = `Ride #${daily.number} complete`;
  $('result-points').textContent = points;
  $('result-metres').textContent = `${(points * METRES_PER_POINT).toLocaleString('en-GB')}m ridden`;
  $('result-band').className = `result-band tier-${rank.id}`;
  $('result-band').replaceChildren(tierIcon(rank.id, 36), ` ${rank.label}`);
  $('result-line').textContent = RANKS.find((r) => r.tier === rank.id).line;
  $('result-best').textContent = `Daily best ${best}`;

  drawLog(ride.rounds);
  drawBands(rank.id);
  drawReview(daily.questions, ride.rounds);
  startCountdown();
  $('share').onclick = () => copyResult(shareText(daily, ride.rounds, points));

  drawCurve(points, ride.spread);
  if (!ride.spread) {
    api.score(daily.date, points)
      .then((spread) => { ride.spread = spread; save(); drawCurve(points, spread); })
      .catch(() => { $('percentile').textContent = "Couldn't reach today's scores"; });
  }
  collegeSection({ daily, ride, points, save });
}

async function copyResult(text) {
  const button = $('share');
  try {
    await navigator.clipboard.writeText(text);
    button.textContent = 'Copied!';
    setTimeout(() => { button.textContent = 'Copy result'; }, 1800);
  } catch {
    prompt('Copy your result:', text);
  }
}

/** Today's scores as a smoothed curve. `spread` is { counts: number[], total, below }. */
function drawCurve(points, spread) {
  const base = 110;
  const x = (p) => 10 + (p / MAX_POINTS) * 428;
  const parts = [svg('line', { class: 'axis', x1: 10, x2: 438, y1: base, y2: base })];
  let height = () => 0;
  const others = spread ? spread.total - 1 : 0;

  if (others > 0) {
    const width = MAX_POINTS / spread.counts.length;
    const raw = (p) => spread.counts.reduce((sum, n, i) => sum + n * Math.exp(-(((p - (i + 0.5) * width) / 45) ** 2) / 2), 0);
    const samples = Array.from({ length: 71 }, (_, i) => i * 10);
    const peak = Math.max(...samples.map(raw));
    height = (p) => (raw(p) / peak) * 95;
    const line = samples.map((p) => `${x(p).toFixed(1)},${(base - height(p)).toFixed(1)}`).join(' ');
    parts.push(svg('polygon', { class: 'area', points: `${x(0)},${base} ${line} ${x(MAX_POINTS)},${base}` }));
    parts.push(svg('polyline', { class: 'line', points: line }));
    $('percentile').textContent = `Better than ${Math.min(99, Math.floor((spread.below / others) * 100))}% of today's riders`;
  } else {
    $('percentile').textContent = spread ? 'First rider of the day' : '';
  }

  const y = base - height(points);
  parts.push(svg('circle', { class: 'you', cx: x(points), cy: y, r: 4.5 }));
  parts.push(svg('text', { class: 'you', x: Math.min(Math.max(x(points), 14), 434), y: base + 30 }, 'YOU'));
  for (let p = 0; p <= MAX_POINTS; p += 100) parts.push(svg('text', { x: x(p), y: base + 15 }, String(p)));
  $('curve').replaceChildren(...parts);
}

/* ---- College leaderboard ------------------------------------------------- */

function collegeSection({ daily, ride, points, save }) {
  const section = $('colleges');
  const board = el('div');
  const top = el('div');
  section.replaceChildren(top, board);
  let tab = 'today';
  let data = null;

  const drawBoard = () => {
    const rows = data?.[tab] ?? [];
    const tabs = el('div', { className: 'tabs' }, ...[['today', 'Today'], ['allTime', 'All time']].map(([id, label]) => {
      const button = el('button', { type: 'button', onclick: () => { tab = id; drawBoard(); } }, label);
      button.setAttribute('aria-selected', String(tab === id));
      return button;
    }));
    const list = el('ol', { className: 'board' }, ...rows.map((row, i) => {
      const fill = el('i');
      fill.style.width = `${(row.average / MAX_POINTS) * 100}%`;
      return el('li', { className: row.college === ride.college ? 'mine' : '' },
        el('span', {}, String(i + 1)), el('span', {}, row.college), el('span', { className: 'bar' }, fill),
        el('span', {}, String(row.average)), el('span', {}, String(row.riders)));
    }));
    const note = !data ? "Couldn't reach the leaderboard"
      : rows.length ? 'average score · riders · colleges need 3 riders to appear' : 'Nobody here yet. A college appears once 3 people ride for it.';
    board.replaceChildren(tabs, list, el('p', { className: 'board-note' }, note));
  };

  const join = async (college) => {
    data = await api.joinCollege(daily.date, points, college);
    ride.college = college;
    save();
    store.set('college', college);
    drawTop();
    drawBoard();
  };

  const drawTop = (message) => {
    if (ride.college) {
      top.replaceChildren(el('p', { className: 'join-label' }, `Riding for ${ride.college}`));
      return;
    }
    const select = el('select', { ariaLabel: 'College' }, el('option', { value: '' }, 'choose…'),
      ...COLLEGES.map((name) => el('option', { value: name }, name)));
    select.value = store.get('college') ?? '';
    const button = el('button', { type: 'button', className: 'btn small' }, 'Join');
    button.onclick = async () => {
      if (!select.value) return;
      button.disabled = true;
      try { await join(select.value); } catch (error) { drawTop(error.message); }
    };
    top.replaceChildren(el('p', { className: 'join-label' }, message ?? 'Which college are you riding for?'),
      el('div', { className: 'join' }, select, button));
  };

  drawTop();
  api.colleges().then((result) => { data ??= result; }).catch(() => {}).finally(drawBoard);
}

/* ---- Log, ranks and answers ---------------------------------------------- */

function drawLog(rounds) {
  const columns = el('div', { className: 'log-columns' }, ...rounds.map((round, i) => {
    const height = TIER_BY_ID[round.tier]?.points ?? 0;
    const stem = el('div', { className: 'stem' });
    stem.style.height = `${height}%`;
    const dot = tierIcon(round.tier, 24);
    dot.style.bottom = `${height}%`;
    return el('div', { className: `log-column tier-${round.tier}`, title: round.name ?? 'No answer' }, stem, dot, el('span', {}, String(i + 1)));
  }));
  const grid = [0, 25, 50, 75, 100].map((value) => {
    const line = el('div', { className: 'log-grid' }, el('span', {}, String(value)));
    line.style.bottom = `calc(24px + (100% - 50px) * ${value / 100})`;
    return line;
  });
  $('log').replaceChildren(...grid, columns);
}

function drawBands(current) {
  $('bands').replaceChildren(...RANKS.map((rank, i) => {
    const top = RANKS[i + 1] ? RANKS[i + 1].min - 1 : MAX_POINTS;
    return el('li', { className: `tier-${rank.tier}${rank.tier === current ? ' current' : ''}` },
      tierIcon(rank.tier, 24), el('span', { className: 'range' }, `${rank.min}–${top}`),
      el('b', {}, TIER_BY_ID[rank.tier].label), el('span', { className: 'text' }, rank.line));
  }));
}

function drawReview(questions, rounds) {
  $('review').replaceChildren(...questions.map((question, i) => {
    const round = rounds[i];
    const items = [...question.answers]
      .sort((a, b) => TIER_BY_ID[b.tier].points - TIER_BY_ID[a.tier].points)
      .map((a) => el('li', { className: `tier-${a.tier}` }, el('span', {}, a.name), el('span', {}, `${TIER_BY_ID[a.tier].label} · ${TIER_BY_ID[a.tier].points}`)));
    const search = el('input', { type: 'text', className: 'search', placeholder: 'search answers…', ariaLabel: 'Search answers' });
    search.oninput = () => {
      const wanted = search.value.trim().toLowerCase();
      items.forEach((item) => { item.hidden = !item.textContent.toLowerCase().includes(wanted); });
    };
    const source = question.source
      ? el('p', { className: 'source' }, 'Source: ', el('a', { href: question.source, target: '_blank', rel: 'noopener noreferrer' }, 'Wikipedia'))
      : el('p', { className: 'source' }, 'Submitted by a player');
    return el('details', { className: `round tier-${round.tier}` },
      el('summary', {}, el('span', {}, String(i + 1)), el('span', { className: 'q' }, question.prompt), el('span', { className: 'a' }, round.name ?? '—')),
      el('div', { className: 'body' }, search, el('ul', { className: 'answers' }, ...items), source));
  }));
}

let countdown;
function startCountdown() {
  clearInterval(countdown);
  const pad = (n) => String(n).padStart(2, '0');
  const clock = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
  });
  const tick = () => {
    const [h, m, s] = clock.format(new Date()).split(':').map(Number);
    const left = 86400 - (h * 3600 + m * 60 + s);
    $('countdown').replaceChildren('Next ride in ', el('b', {}, `${pad(Math.floor(left / 3600))}:${pad(Math.floor(left / 60) % 60)}:${pad(left % 60)}`));
  };
  tick();
  countdown = setInterval(tick, 1000);
}
