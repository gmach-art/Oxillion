import { TIERS } from './engine.js';

const $ = (id) => document.getElementById(id);
let token = sessionStorage.getItem('oxillion-review') ?? '';

function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children); // text nodes only, so submitted text is never parsed as HTML
  return node;
}

async function call(method, path, body) {
  const response = await fetch(`/api/review/${path}`, {
    method, headers: { authorization: `Bearer ${token}` }, body: body && JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(new Error(data.error ?? 'Something went wrong'), { status: response.status });
  return data;
}

function say(text, kind = '') {
  $('message').className = `status ${kind}`;
  $('message').textContent = text;
}

/** Start with a spread from common to rare, since players list obvious answers first. */
const guessTier = (i, total) => TIERS[Math.min(TIERS.length - 1, Math.floor((i / total) * TIERS.length))].id;

function answerRow(name, tier) {
  const select = el('select', { ariaLabel: 'Rank' }, ...TIERS.map((t) => el('option', { value: t.id }, `${t.label} ${t.points}`)));
  const recolour = () => { row.className = `answer-row tier-${select.value}`; };
  const row = el('div', {},
    el('input', { type: 'text', value: name, ariaLabel: 'Answer', placeholder: 'Answer' }),
    el('input', { type: 'text', ariaLabel: 'Other spellings', placeholder: 'Other spellings, comma separated' }),
    select,
    el('button', { type: 'button', textContent: '×', title: 'Remove answer', onclick: () => row.remove() }));
  select.value = tier;
  select.onchange = recolour;
  recolour();
  return row;
}

function pendingCard(item) {
  const prompt = el('input', { type: 'text', value: item.prompt, maxLength: 160 });
  const rows = el('div', {}, ...item.answers.map((a, i) => answerRow(a, guessTier(i, item.answers.length))));
  const act = (work, done) => async () => {
    card.querySelectorAll('button').forEach((b) => { b.disabled = true; });
    try {
      await work();
      say(done, 'good');
      await load();
    } catch (error) {
      say(error.message, 'bad');
      card.querySelectorAll('button').forEach((b) => { b.disabled = false; });
      scrollTo({ top: 0, behavior: 'smooth' });
    }
  };
  const approve = () => call('POST', `submissions/${item.id}`, {
    prompt: prompt.value,
    answers: [...rows.children].map((row) => {
      const [name, aliases, tier] = row.children;
      return { name: name.value, aliases: aliases.value.split(','), tier: tier.value };
    }),
  });
  const card = el('article', { className: 'panel' },
    el('p', { className: 'eyebrow' }, `Received ${item.created_on}`),
    el('label', {}, 'Prompt', prompt),
    ...(item.note ? [el('p', {}, `Note: ${item.note}`)] : []),
    el('label', {}, 'Answers and ranks'),
    rows,
    el('button', { type: 'button', className: 'chip-link', onclick: () => rows.append(answerRow('', 'dphil')) }, '+ Add answer'),
    el('div', { className: 'buttons' },
      el('button', { type: 'button', className: 'action pink', onclick: act(approve, 'Approved. It joins the pool from the next new ride.') }, 'Approve'),
      el('button', { type: 'button', className: 'action plain', onclick: act(() => call('DELETE', `submissions/${item.id}`), 'Rejected and deleted.') }, 'Reject + delete')));
  return card;
}

function liveCard(question) {
  return el('details', { className: 'round' },
    el('summary', {}, el('span', { className: 'q' }, question.prompt), el('span', {}, `${question.answers.length} answers`)),
    el('div', { className: 'body' },
      el('p', {}, question.answers.map((a) => `${a.name} (${TIERS.find((t) => t.id === a.tier).label})`).join(', ')),
      el('button', {
        type: 'button', className: 'chip-link', textContent: 'Remove from the game',
        onclick: async () => {
          if (!confirm(`Remove "${question.prompt}" from future rides?`)) return;
          try { await call('DELETE', `questions/${question.id}`); await load(); } catch (error) { say(error.message, 'bad'); }
        },
      })));
}

async function load() {
  const [pending, live] = await Promise.all([call('GET', 'submissions'), call('GET', 'questions')]);
  $('login').hidden = true;
  $('desk').hidden = false;
  $('pending-title').textContent = `Waiting for review (${pending.length})`;
  $('pending').replaceChildren(...(pending.length ? pending.map(pendingCard) : [el('p', {}, 'Nothing waiting. Go for a pint.')]));
  $('live').replaceChildren(...(live.length ? live.map(liveCard) : [el('p', {}, 'No player questions yet.')]));
}

$('login').addEventListener('submit', async (event) => {
  event.preventDefault();
  token = $('token').value;
  try {
    say('');
    await load();
    sessionStorage.setItem('oxillion-review', token);
  } catch (error) { say(error.message, 'bad'); }
});

if (token) load().catch(() => sessionStorage.removeItem('oxillion-review'));
