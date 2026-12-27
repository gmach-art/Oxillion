import { METRES_PER_POINT, MAX_POINTS, RANKS, TIERS, TIER_BY_ID, rankFor } from './engine.js';
import { tierIcon } from './icons.js';

const $ = (id) => document.getElementById(id);

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

function svg(tag, attributes, text) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  if (text) node.textContent = text;
  return node;
}

export function shareText({ daily, rounds, points }) {
  const rank = rankFor(points);
  const trail = rounds.map((r) => TIER_BY_ID[r.tier]?.emoji ?? '🪫').join('');
  return [
    `Oxillion #${daily.number} 🛴 ${points}/${MAX_POINTS}`,
    trail,
    `Rode ${(points * METRES_PER_POINT).toLocaleString('en-GB')}m · ${rank.label}`,
    location.protocol.startsWith('http') ? location.origin : '',
  ].filter(Boolean).join('\n');
}

export function renderResults({ daily, rounds, points, spread }) {
  const rank = rankFor(points);
  $('done-number').textContent = `Ride #${daily.number} complete`;
  $('done-points').textContent = points;
  $('done-metres').textContent = `${(points * METRES_PER_POINT).toLocaleString('en-GB')}m`;
  $('done-icon').replaceChildren(tierIcon(rank.id, 64));
  $('done-rank').className = `done-rank tier-${rank.id}`;
  $('done-rank').textContent = rank.label;

  drawCurve(points, spread);
  drawLog(rounds);
  drawBands(points);
  drawScheme(daily.questions, rounds);

  $('share').onclick = async () => {
    const text = shareText({ daily, rounds, points });
    try {
      await navigator.clipboard.writeText(text);
      $('share').textContent = 'Copied!';
    } catch {
      prompt('Copy your result:', text);
    }
    setTimeout(() => { $('share').textContent = 'Copy result'; }, 1800);
  };
  startCountdown();
}

/** Today's scores as a smoothed curve. `spread` is { counts: number[], total, below }. */
function drawCurve(points, spread) {
  const chart = $('curve');
  const base = 135;
  const x = (p) => (p / MAX_POINTS) * 700;
  chart.replaceChildren(svg('line', { class: 'axis', x1: 0, x2: 700, y1: base, y2: base }));

  const others = spread ? spread.total - 1 : 0;
  if (others > 0) {
    const { counts } = spread;
    const smooth = counts.map((_, i) => [-2, -1, 0, 1, 2]
      .reduce((sum, d) => sum + (counts[i + d] ?? 0) * [6, 4, 1][Math.abs(d)], 0));
    const peak = Math.max(...smooth);
    const line = smooth.map((v, i) => `${((i + 0.5) / counts.length) * 700},${base - (v / peak) * 110}`);
    chart.append(svg('polyline', { class: 'line', points: [`0,${base}`, ...line, `700,${base}`].join(' ') }));
    $('percentile').textContent = `Better than ${Math.floor((spread.below / others) * 100)}% of today's riders`;
  } else {
    $('percentile').textContent = spread ? 'First rider of the day' : '';
  }

  const labelX = Math.min(Math.max(x(points), 18), 682);
  chart.append(
    svg('line', { class: 'you', x1: x(points), x2: x(points), y1: base - 26, y2: base + 6 }),
    svg('text', { class: 'you-label', x: labelX, y: base - 32, 'text-anchor': 'middle' }, 'YOU'),
  );
  for (let p = 0; p <= MAX_POINTS; p += 100) {
    const anchor = p === 0 ? 'start' : p === MAX_POINTS ? 'end' : 'middle';
    chart.append(svg('text', { x: x(p), y: base + 24, 'text-anchor': anchor }, String(p)));
  }
}

function drawLog(rounds) {
  const log = $('log');
  log.replaceChildren(...rounds.map((round) => {
    const spire = el('div', 'spire');
    spire.style.height = `${Math.max(4, (TIER_BY_ID[round.tier]?.points ?? 0) * 1.25)}px`;
    const column = el('div', `tier-${round.tier}`, tierIcon(round.tier, 24), spire);
    column.title = round.name ?? 'No answer';
    return column;
  }));
  if (!log.nextElementSibling.classList.contains('log-numbers')) {
    log.after(el('div', 'log-numbers', ...rounds.map((_, i) => el('span', '', String(i + 1)))));
  }
}

function drawBands(points) {
  const current = rankFor(points).id;
  $('bands').replaceChildren(...RANKS.map((rank, i) => {
    const next = RANKS[i + 1];
    const { label } = TIER_BY_ID[rank.tier];
    const row = el('tr', `tier-${rank.tier}${rank.tier === current ? ' you' : ''}`,
      el('td', '', tierIcon(rank.tier, 24)),
      el('td', '', next ? `${rank.min}–${next.min - 1}` : `${rank.min}+`),
      el('td', '', `${label}. ${rank.line}`));
    return row;
  }));
}

function drawScheme(questions, rounds) {
  const scheme = $('scheme');
  if (scheme.childElementCount) return; // keep any round the player has opened
  scheme.append(...questions.map((question, i) => {
    const round = rounds[i];
    const body = el('div', 'body');
    for (const tier of [...TIERS].reverse()) {
      const names = question.answers.filter((a) => a.tier === tier.id).map((a) => a.name);
      if (!names.length) continue;
      body.append(el('div', `tier-${tier.id}`, el('h4', '', `${tier.label} · ${tier.points}`), el('p', '', names.join(', '))));
    }
    if (question.source) {
      const link = el('a', '', 'Wikipedia');
      link.href = question.source;
      link.rel = 'noopener noreferrer';
      link.target = '_blank';
      body.append(el('p', '', 'Source: ', link));
    } else {
      body.append(el('p', '', 'Submitted by a player'));
    }
    return el('details', `round tier-${round.tier}`,
      el('summary', '', el('span', '', String(i + 1)), el('span', 'q', question.prompt), el('span', 'a', round.name ?? '—')),
      body);
  }));
}

let countdown;
function startCountdown() {
  clearInterval(countdown);
  const tick = () => {
    const [h, m, s] = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }).format(new Date()).split(':').map(Number);
    const left = 86400 - (h * 3600 + m * 60 + s);
    const pad = (n) => String(n).padStart(2, '0');
    $('countdown').textContent = `Next ride in ${pad(Math.floor(left / 3600))}:${pad(Math.floor(left / 60) % 60)}:${pad(left % 60)}`;
  };
  tick();
  countdown = setInterval(tick, 1000);
}
