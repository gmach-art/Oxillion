import {
  ROUNDS, SECONDS_PER_ROUND, METRES_PER_POINT, TIERS, TIER_BY_ID, rankFor, judge, oxfordDate,
} from './engine.js';
import { createScene } from './scene.js';
import { tierIcon } from './icons.js';
import { sound, soundOn, toggleSound } from './sound.js';
import { api } from './api.js';
import { renderResults } from './results.js';

const $ = (id) => document.getElementById(id);
const show = (id, visible = true) => { $(id).hidden = !visible; };
const wait = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

/* Signs along the ride. Distances are in game metres, not a real map. */
const PLACES = [
  [60, 'Thornhill Park & Ride'], [900, 'the Headington Shark swims overhead'], [1600, 'Brookes: a friendly wave'],
  [2300, 'South Park: best view of the spires'], [3000, 'The Plain roundabout. good luck'], [3500, 'MAGDALEN BRIDGE', true],
  [4000, 'Exam Schools: carnations on'], [4500, 'ALL SOULS COLLEGE', true], [5000, 'the Rad Cam'],
  [5500, 'the Bod: silence please'], [6000, 'Broad Street'], [6500, "St Giles': kebab stop"], [6950, 'the end of the road'],
];

/* ---- Saved ride ---------------------------------------------------------- */

const STORAGE_KEY = 'oxillion-ride';

function loadRide(date) {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return saved?.date === date && Array.isArray(saved.rounds) ? saved : null;
  } catch { return null; }
}

function saveRide() {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(ride)); } catch { /* private browsing */ }
}

let daily; // { date, number, questions }
let ride; // { date, rounds: [{ tier, name }], spread }
const points = () => ride.rounds.reduce((sum, r) => sum + (TIER_BY_ID[r.tier]?.points ?? 0), 0);

/* ---- Scene and roadside signs -------------------------------------------- */

const roadside = $('roadside');
const placeSigns = PLACES.map(([metres, text, major]) => {
  const el = document.createElement('div');
  el.className = `place${major ? ' major' : ''}`;
  el.textContent = `── ${text}`;
  roadside.append(el);
  return { metres, el };
});
let posts = [];

const scene = createScene($('scene'), ({ metres, toScreen, groundY }) => {
  $('distance').textContent = `${Math.round(metres / 10) * 10}m`;
  if (!['riding', 'feedback'].includes(document.body.dataset.phase)) return;
  for (const sign of placeSigns) place(sign, toScreen(sign.metres), groundY - 14);
  for (const post of posts) {
    place(post, toScreen(post.metres));
    post.el.style.height = `${groundY - 82}px`;
    if (!post.passed && metres >= post.metres - 1) {
      post.passed = true;
      post.el.classList.add('passed');
      if (document.body.dataset.phase === 'riding') sound.tick();
    }
  }
});

function place({ el }, x, y = 0) {
  const visible = x > -400 && x < innerWidth + 20;
  el.style.visibility = visible ? 'visible' : 'hidden';
  if (visible) el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
}

function plantPosts(start) {
  posts.forEach((post) => post.el.remove());
  posts = TIERS.map((tier) => {
    const el = document.createElement('div');
    el.className = `post tier-${tier.id}`;
    const label = document.createElement('span');
    label.append(tierIcon(tier.id, 16), ` ${tier.label} · ${tier.points}`);
    // Fresher and Union Hack sit close together, so stagger the labels.
    if (tier.id === 'hack') label.style.marginTop = '28px';
    el.append(label);
    roadside.append(el);
    return { el, metres: start + tier.points * METRES_PER_POINT, passed: false };
  });
}

/* ---- Phases -------------------------------------------------------------- */

const LIFT = {
  intro: () => Math.round(document.querySelector('.intro').offsetHeight * 0.7),
  answering: () => 64, done: () => 0,
};

function setPhase(phase) {
  document.body.dataset.phase = phase;
  scene.lift((LIFT[phase] ?? LIFT.answering)());
  scene.cruise(phase !== 'feedback');
}

function updateHud(current) {
  $('score').textContent = points();
  $('prompt-count').textContent = `Prompt ${current + 1} of ${ROUNDS}`;
  $('dots').replaceChildren(...Array.from({ length: ROUNDS }, (_, i) => {
    const dot = document.createElement('i');
    dot.className = i < ride.rounds.length ? 'done' : i === current ? 'cur' : '';
    return dot;
  }));
}

async function playRound(index) {
  const question = daily.questions[index];
  show('landed', false);
  show('next-wrap', false);
  updateHud(index);
  $('card-round').textContent = `Prompt ${index + 1} of ${ROUNDS}`;
  $('card-prompt').textContent = question.prompt;
  show('card');
  setPhase('preview');
  $('ride').disabled = true;
  $('answer').value = '';

  show('pill');
  for (let left = 3; left > 0; left--) {
    const count = document.createElement('b');
    count.textContent = left;
    $('pill').replaceChildren('setting off · the clock starts in ', count);
    await wait(900);
  }
  show('pill', false);

  setPhase('answering');
  sound.bell();
  const answer = await collectAnswer(question);
  show('reject', false);
  show('correction', false);
  show('card', false);
  $('answer').blur();

  ride.rounds.push({ tier: answer?.tier ?? 'miss', name: answer?.name ?? null });
  saveRide();
  await rideHome(index, answer);
}

/** Resolves with the accepted answer, or null when the clock runs out. */
function collectAnswer(question) {
  const input = $('answer');
  const dock = $('dock');
  const deadline = performance.now() + SECONDS_PER_ROUND * 1000;
  let suggestion = null;
  let lastSecond = SECONDS_PER_ROUND;
  input.focus({ preventScroll: true });

  return new Promise((resolve) => {
    const events = new AbortController();
    const finish = (answer) => {
      events.abort();
      clearInterval(clock);
      dock.classList.remove('hot');
      resolve(answer);
    };

    const tick = () => {
      const left = Math.max(0, deadline - performance.now());
      const seconds = Math.ceil(left / 1000);
      $('time').textContent = seconds;
      $('fuse').style.transform = `scaleX(${left / (SECONDS_PER_ROUND * 1000)})`;
      dock.classList.toggle('hot', seconds <= 5);
      if (seconds !== lastSecond && seconds <= 5 && seconds > 0) sound.tick();
      lastSecond = seconds;
      if (!left) finish(null);
    };
    const clock = setInterval(tick, 50);
    tick();

    input.addEventListener('input', () => {
      suggestion = null;
      show('correction', false);
      show('reject', false);
      $('ride').disabled = !input.value.trim();
    }, { signal: events.signal });

    dock.addEventListener('submit', (event) => {
      event.preventDefault();
      if (suggestion) { finish(suggestion); return; }
      const result = judge(question, input.value);
      show('reject', false);
      if (result.status === 'hit') {
        finish(result.answer);
      } else if (result.status === 'suggest') {
        suggestion = result.answer;
        const name = document.createElement('b');
        name.textContent = result.answer.name;
        const hint = document.createElement('small');
        hint.textContent = 'press enter to confirm · or keep typing';
        $('correction').replaceChildren('did you mean ', name, '?', hint);
        show('correction');
      } else if (result.status === 'miss') {
        sound.reject();
        $('reject').textContent = `“${input.value.trim()}”: not on the reading list. try again`;
        void $('dock').offsetWidth; // restart the shake
        show('reject');
        input.select();
      }
    }, { signal: events.signal });
  });
}

async function rideHome(index, answer) {
  const tier = TIER_BY_ID[answer?.tier];
  const start = (points() - (tier?.points ?? 0)) * METRES_PER_POINT;
  plantPosts(start);
  setPhase('riding');
  if (tier) {
    scene.rideTo(points() * METRES_PER_POINT);
    sound.whirr();
    await wait(300);
    while (!scene.arrived) await wait(60);
  }

  updateHud(Math.min(index + 1, ROUNDS - 1));
  const key = tier?.id ?? 'miss';
  $('landed').className = `landed tier-${key}`;
  $('landed-icon').replaceChildren(tierIcon(key, 64));
  $('landed-tier').textContent = tier?.label ?? 'Flat battery';
  $('landed-answer').textContent = answer ? `“${answer.name}”` : 'No answer in time';
  const gained = document.createElement('b');
  gained.textContent = `+${tier?.points ?? 0} pts`;
  $('landed-points').replaceChildren(gained, ` · ride ${(tier?.points ?? 0) * METRES_PER_POINT}m`);
  $('landed-blurb').textContent = tier?.blurb ?? 'Left at the kerb by the Exam Schools';
  scene.wearMortarboard(rankFor(points()).id === 'allsouls');
  setPhase('feedback');
  show('landed');
  sound.land(key);

  const last = index === ROUNDS - 1;
  $('next').textContent = last ? 'See results ▶' : 'Ride on ▶';
  show('next-wrap');
  $('next').focus({ preventScroll: true });
  await new Promise((resolve) => { $('next').addEventListener('click', resolve, { once: true }); });
}

async function play() {
  for (let i = ride.rounds.length; i < ROUNDS; i++) await playRound(i);
  finish();
}

async function finish() {
  for (const id of ['card', 'landed', 'next-wrap', 'pill']) show(id, false);
  const total = points();
  scene.jumpTo(total * METRES_PER_POINT);
  scene.wearMortarboard(rankFor(total).id === 'allsouls');
  setPhase('done');
  show('done');
  const results = { daily, rounds: ride.rounds, points: total };
  renderResults({ ...results, spread: ride.spread });
  if (!ride.spread) {
    try {
      ride.spread = await api.score(daily.date, total);
      saveRide();
      renderResults({ ...results, spread: ride.spread });
    } catch { /* the tally is a nicety; the results stand without it */ }
  }
}

/* ---- Menus and the submission form --------------------------------------- */

document.addEventListener('click', (event) => {
  const opener = event.target.closest('[data-open]');
  if (opener) {
    document.querySelectorAll('dialog[open]').forEach((d) => d.close());
    $(opener.dataset.open).showModal();
  }
  if (event.target.closest('[data-close]') || event.target.matches('dialog')) event.target.closest('dialog').close();
});
$('menu-button').addEventListener('click', () => $('menu').showModal());

const syncSound = () => $('sound-button').setAttribute('aria-pressed', soundOn());
$('sound-button').addEventListener('click', () => { toggleSound(); syncSound(); sound.bell(); });
syncSound();

$('submit-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const form = event.target;
  const status = $('submit-status');
  const button = form.querySelector('[type="submit"]');
  const data = Object.fromEntries(new FormData(form));
  button.disabled = true;
  status.className = 'status';
  status.textContent = 'Sending…';
  try {
    await api.submitQuestion({ ...data, confirmed: $('q-confirmed').checked });
    form.reset();
    status.classList.add('good');
    status.textContent = 'Thank you! It has gone to the examiners for review.';
  } catch (error) {
    status.classList.add('bad');
    status.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

/* ---- Start --------------------------------------------------------------- */

$('title').append(...[...'Oxillion'].map((letter, i) => {
  const span = document.createElement('span');
  span.textContent = letter;
  span.setAttribute('aria-hidden', 'true');
  span.style.animationDelay = `${i * -0.35}s`;
  return span;
}));
document.querySelectorAll('[data-tier-icon]').forEach((el) => el.append(tierIcon(el.dataset.tierIcon, 32)));

async function start() {
  const begin = $('begin');
  setPhase('intro');
  try {
    daily = await api.daily();
  } catch (error) {
    $('ride-number').textContent = error.message;
    begin.textContent = 'Try again';
    begin.disabled = false;
    begin.addEventListener('click', () => location.reload(), { once: true });
    return;
  }
  ride = loadRide(daily.date) ?? { date: daily.date, rounds: [] };
  $('ride-number').textContent = `Ride #${daily.number}`;
  if (ride.rounds.length >= ROUNDS) { finish(); return; }

  scene.jumpTo(points() * METRES_PER_POINT);
  if (ride.rounds.length) begin.textContent = '▶ Resume ride ▶';
  begin.disabled = false;
  begin.addEventListener('click', () => { sound.begin(); play(); }, { once: true });
}

document.querySelector('.howto').addEventListener('toggle', () => {
  if (document.body.dataset.phase === 'intro') setPhase('intro');
});
document.addEventListener('visibilitychange', () => { // a tab left open overnight
  if (!document.hidden && daily && document.body.dataset.phase === 'done' && oxfordDate() !== daily.date) location.reload();
});
start();
