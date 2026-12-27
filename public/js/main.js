import {
  ROUNDS, SECONDS_PER_ROUND, METRES_PER_POINT, MAX_POINTS, TIERS, TIER_BY_ID, rankFor, judge, oxfordDate,
} from './engine.js';
import { createScene } from './scene.js';
import { tierIcon } from './icons.js';
import { sound, soundOn, toggleSound } from './sound.js';
import { api } from './api.js';
import { store } from './store.js';
import { renderResults } from './results.js';

const $ = (id) => document.getElementById(id);
const show = (id, visible = true) => { $(id).hidden = !visible; };
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
const phase = () => document.body.dataset.phase;

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/* Stops along the ride, in game metres rather than map ones. Third value: short name for the ruler. */
const LANDMARKS = [
  [0, 'Thornhill Park & Ride', 'Thornhill'], [500, 'The Headington Shark', 'The Shark'], [1100, 'Oxford Brookes', 'Brookes'],
  [1700, 'South Park', 'South Park'], [2300, 'The Plain', 'The Plain'], [2900, 'Magdalen Bridge', 'Magdalen Br.'],
  [3500, 'The Examination Schools', 'Exam Schools'], [4000, "Queen's Lane", "Queen's Lane"], [4500, 'All Souls College', 'All Souls'],
  [5100, 'The Radcliffe Camera', 'Rad Cam'], [5700, 'The Bodleian', 'The Bod'], [6300, "St Giles'", "St Giles'"], [7000, 'Port Meadow', 'Port Meadow'],
];
const ASIDES = [
  [250, 'mind the bus lane'], [800, 'a shark is stuck in that roof'], [1400, 'downhill from here. brakes?'],
  [2000, 'best view of the spires'], [2600, 'a roundabout with opinions'], [3200, 'punts to the left, punts to the right'],
  [3750, 'white carnation, pink carnation, red carnation'], [4250, 'someone is late for a tutorial'],
  [4800, 'the Mallard Song, faintly audible'], [5400, 'silence please'], [6000, 'kebab vans, warming up'], [6650, 'ponies on the horizon'],
];

let daily; // { date, number, questions }
let ride; // { date, rounds: [{ tier, name }], spread, college }
const points = () => ride.rounds.reduce((sum, r) => sum + (TIER_BY_ID[r.tier]?.points ?? 0), 0);
const saveRide = () => store.set('ride', ride);

/* ---- Scene, captions and rank lines -------------------------------------- */

const captions = [
  ...LANDMARKS.map(([metres, text]) => ({
    metres, row: 0, el: el('div', 'caption landmark', `── ${text} ──`, el('small', '', `${metres.toLocaleString('en-GB')}m`)),
  })),
  ...ASIDES.map(([metres, text]) => ({ metres, row: 1, el: el('div', 'caption', `── ${text} ──`) })),
];
$('captions').append(...captions.map((c) => c.el));

const rulerMark = el('div');
rulerMark.id = 'ruler-mark';
$('ruler-track').append(...LANDMARKS.map(([metres, , short]) => {
  const tick = el('i', '', short);
  tick.style.top = `${(metres / (MAX_POINTS * METRES_PER_POINT)) * 100}%`;
  return tick;
}), rulerMark);

let marks = [];

const scene = createScene($('scene'), ({ metres, toScreen, riderX, roadY }) => {
  if (phase() === 'title' || phase() === 'done') return;
  $('distance').textContent = `${Math.round(metres / 10) * 10}m`;
  rulerMark.style.top = `${(metres / (MAX_POINTS * METRES_PER_POINT)) * 100}%`;
  for (const caption of captions) pin(caption.el, toScreen(caption.metres), roadY + (caption.row ? 34 : -34), true);
  for (const mark of marks) {
    pin(mark.el, toScreen(mark.metres), 0);
    if (!mark.passed && metres >= mark.metres - 1) {
      mark.passed = true;
      mark.el.classList.add('passed');
      if (phase() === 'riding') sound.tick();
    }
  }
  if (phase() === 'riding') {
    const half = $('fall').offsetWidth / 2;
    const x = Math.max(10, Math.min(innerWidth - half * 2 - 10, riderX - half));
    $('fall').style.transform = `translateX(${Math.round(x)}px)`;
  }
});

function pin(node, x, y, centred = false) {
  const visible = x > -350 && x < innerWidth + 350;
  node.style.visibility = visible ? '' : 'hidden';
  if (visible) node.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)${centred ? ' translateX(-50%)' : ''}`;
}

function plantMarks(start) {
  marks = TIERS.map((tier) => {
    const label = el('span', '', tierIcon(tier.id, 16), ` ${tier.label} · ${tier.points}`);
    if (tier.id === 'hack') label.style.marginTop = '30px'; // Fresher and Union Hack stand close together
    return { el: el('div', `mark tier-${tier.id}`, label), metres: start + tier.points * METRES_PER_POINT, passed: false };
  });
  $('marks').replaceChildren(...marks.map((m) => m.el));
}

function setPhase(next) {
  document.body.dataset.phase = next;
  const controls = document.querySelector('.title-bottom');
  scene.lift(next === 'title' ? Math.max(0, innerHeight - controls.getBoundingClientRect().top - 14) : 104);
  scene.cruise(next !== 'landed');
}
addEventListener('resize', () => setPhase(phase()));

function updateHud(current) {
  $('score').textContent = points();
  $('prompt-count').textContent = `Prompt ${current + 1} of ${ROUNDS}`;
  $('pips').replaceChildren(...Array.from({ length: ROUNDS }, (_, i) => {
    const round = ride.rounds[i];
    return el('i', round ? `scored tier-${round.tier}` : i === current ? 'current' : '');
  }));
}

/* ---- A round ------------------------------------------------------------- */

async function playRound(index) {
  const question = daily.questions[index];
  show('landing', false);
  show('next-wrap', false);
  updateHud(index);
  $('card-round').textContent = `Prompt ${index + 1} of ${ROUNDS}`;
  $('card-prompt').textContent = question.prompt;
  show('card');
  setPhase('preview');

  show('pill');
  for (let left = 3; left > 0; left--) {
    $('pill').replaceChildren('setting off · the clock starts in ', el('b', '', String(left)));
    await wait(900);
  }
  show('pill', false);

  setPhase('answering');
  sound.bell();
  const answer = await collectAnswer(question);
  show('card', false);
  $('answer').blur();
  ride.rounds.push({ tier: answer?.tier ?? 'miss', name: answer?.name ?? null });
  saveRide();
  await rideAndLand(index, answer);
}

/** Resolves with the accepted answer, or null when the clock runs out. */
function collectAnswer(question) {
  const input = $('answer');
  const bar = $('answer-bar');
  const total = SECONDS_PER_ROUND * 1000;
  const deadline = performance.now() + total;
  let suggestion = null;
  let lastSecond = SECONDS_PER_ROUND;

  const status = (kind, ...content) => {
    $('answer-status').className = kind;
    $('answer-status').replaceChildren(...content);
  };
  input.value = '';
  $('ride').disabled = true;
  status('');
  input.focus({ preventScroll: true });

  return new Promise((resolve) => {
    const events = new AbortController();
    const finish = (answer) => {
      events.abort();
      clearInterval(clock);
      bar.classList.remove('hot');
      resolve(answer);
    };

    const tick = () => {
      const left = Math.max(0, deadline - performance.now());
      const seconds = Math.ceil(left / 1000);
      $('ring-number').textContent = seconds;
      $('ring-arc').style.strokeDashoffset = 113.1 * (1 - left / total);
      $('timebar').style.transform = `scaleX(${left / total})`;
      bar.classList.toggle('hot', seconds <= 5);
      if (seconds !== lastSecond && seconds <= 5 && seconds > 0) sound.tick();
      lastSecond = seconds;
      if (!left) finish(null);
    };
    const clock = setInterval(tick, 50);
    tick();

    input.addEventListener('input', () => {
      suggestion = null;
      status('');
      $('ride').disabled = !input.value.trim();
    }, { signal: events.signal });

    bar.addEventListener('submit', (event) => {
      event.preventDefault();
      if (suggestion) { finish(suggestion); return; }
      const result = judge(question, input.value);
      if (result.status === 'hit') {
        finish(result.answer);
      } else if (result.status === 'suggest') {
        suggestion = result.answer;
        status('fix', `did you mean ${result.answer.name}?`, el('small', '', 'press enter to confirm · or keep typing'));
      } else if (result.status === 'miss') {
        sound.reject();
        status('bad', `“${input.value.trim()}” isn't on the list. try again`);
        input.classList.remove('shake');
        void input.offsetWidth; // restart the animation
        input.classList.add('shake');
        input.select();
      }
    }, { signal: events.signal });
  });
}

async function rideAndLand(index, answer) {
  const tier = TIER_BY_ID[answer?.tier];
  const key = tier?.id ?? 'miss';
  const gained = tier?.points ?? 0;
  if (tier) {
    plantMarks((points() - gained) * METRES_PER_POINT);
    $('fall').className = `tier-${key}`;
    $('fall').textContent = `“${answer.name}”`;
    show('fall');
    setPhase('riding');
    scene.rideTo(points() * METRES_PER_POINT);
    sound.whirr();
    await wait(400);
    while (!scene.arrived) await wait(60);
    show('fall', false);
  }

  updateHud(index);
  $('score').classList.remove('slam');
  void $('score').offsetWidth;
  if (gained) $('score').classList.add('slam');
  $('landing').className = `panel tier-${key}`;
  $('land-icon').replaceChildren(tierIcon(key, 48));
  $('land-tier').textContent = tier?.label ?? 'Flat battery';
  $('land-answer').textContent = answer ? `“${answer.name}”` : '—';
  $('land-points').textContent = `+${gained} PTS · rode ${(gained * METRES_PER_POINT).toLocaleString('en-GB')}m`;
  $('land-quip').textContent = tier?.blurb ?? 'Out of time, and out of charge.';
  scene.wearMortarboard(rankFor(points()).id === 'allsouls');
  setPhase('landed');
  show('landing');
  sound.land(key);

  $('next').textContent = index === ROUNDS - 1 ? 'See results ▶' : 'Ride on ▶';
  $('next-wrap').className = `tier-${key}`;
  show('next-wrap');
  $('next').focus({ preventScroll: true });
  await new Promise((resolve) => { $('next').addEventListener('click', resolve, { once: true }); });
}

/* ---- Finishing ----------------------------------------------------------- */

async function finish() {
  show('landing', false);
  show('next-wrap', false);
  const total = points();
  scene.jumpTo(total * METRES_PER_POINT);
  scene.wearMortarboard(rankFor(total).id === 'allsouls');
  setPhase('done');
  show('results');
  const best = Math.max(total, store.get('best') ?? 0);
  store.set('best', best);
  renderResults({ daily, ride, points: total, best, save: saveRide });
}

/* ---- Buttons, dialogs and the submission form ---------------------------- */

document.addEventListener('click', (event) => {
  const { target } = event;
  const opener = target.closest('[data-open]');
  if (opener) $(opener.dataset.open).showModal();
  else if (target.closest('[data-close]') || target.matches('dialog')) target.closest('dialog').close();
});

$('results').addEventListener('scroll', () => document.body.classList.toggle('scrolled', $('results').scrollTop > 20), { passive: true });

const syncSound = () => $('sound-button').setAttribute('aria-pressed', soundOn());
$('sound-button').addEventListener('click', () => { toggleSound(); syncSound(); sound.bell(); });
syncSound();

$('tier-list').append(...TIERS.map((tier) => el('li', `tier-${tier.id}`,
  el('span', '', tierIcon(tier.id, 24), tier.label), el('span', '', `${tier.points} pts`))));

$('submit-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const status = $('submit-status');
  const button = form.querySelector('[type="submit"]');
  button.disabled = true;
  status.className = 'status';
  status.textContent = 'Sending…';
  try {
    await api.submitQuestion({ ...Object.fromEntries(new FormData(form)), confirmed: $('q-confirmed').checked });
    form.reset();
    status.classList.add('good');
    status.textContent = 'Thank you! It has gone off for review.';
  } catch (error) {
    status.classList.add('bad');
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

/* ---- Start --------------------------------------------------------------- */

async function start() {
  const begin = $('begin');
  setPhase('title');
  document.fonts.ready.then(() => { if (phase() === 'title') setPhase('title'); });
  const best = store.get('best');
  if (best) { $('best').textContent = `Best ${best}`; show('best'); }
  try {
    daily = await api.daily();
  } catch (error) {
    $('ride-number').textContent = error.message;
    begin.textContent = 'Try again';
    begin.disabled = false;
    begin.addEventListener('click', () => location.reload(), { once: true });
    return;
  }
  const saved = store.get('ride');
  ride = saved?.date === daily.date && Array.isArray(saved.rounds) ? saved : { date: daily.date, rounds: [] };
  $('ride-number').textContent = `Ride #${daily.number}`;
  if (ride.rounds.length >= ROUNDS) { finish(); return; }

  scene.jumpTo(points() * METRES_PER_POINT);
  if (ride.rounds.length) begin.textContent = '▼ Resume ride ▼';
  begin.disabled = false;
  begin.addEventListener('click', async () => {
    sound.begin();
    for (let i = ride.rounds.length; i < ROUNDS; i++) await playRound(i);
    finish();
  }, { once: true });
}

document.addEventListener('visibilitychange', () => { // a tab left open overnight
  if (!document.hidden && daily && phase() === 'done' && oxfordDate() !== daily.date) location.reload();
});
start();
