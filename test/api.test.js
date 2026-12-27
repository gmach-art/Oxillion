import test, { after, before, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { getPlatformProxy } from 'wrangler';
import worker from '../src/worker.js';
import { oxfordDate } from '../public/js/engine.js';

let platform;
let env;
const unlimited = { limit: async () => ({ success: true }) };

before(async () => {
  platform = await getPlatformProxy({ persist: false });
  env = {
    DB: platform.env.DB, REVIEW_TOKEN: 'secret',
    SUBMIT_LIMIT: unlimited, SCORE_LIMIT: unlimited, REVIEW_LIMIT: unlimited,
  };
  const schema = readFileSync(new URL('../schema.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');
  for (const statement of schema.split(';').map((s) => s.trim()).filter(Boolean)) await env.DB.prepare(statement).run();
});
after(() => platform.dispose());
beforeEach(async () => {
  for (const table of ['submissions', 'community_questions', 'daily', 'scores', 'college_scores']) await env.DB.exec(`DELETE FROM ${table}`);
});

async function call(method, path, { body, token, bindings = env } = {}) {
  const response = await worker.fetch(new Request(`https://oxillion.test${path}`, {
    method,
    headers: { 'cf-connecting-ip': '203.0.113.7', ...(token && { authorization: `Bearer ${token}` }) },
    body: body === undefined ? undefined : JSON.stringify(body),
  }), bindings);
  return { status: response.status, data: await response.json() };
}

const submission = { prompt: 'Name a kebab van in Oxford', answers: 'Hassans\nAhmeds\nHussains', note: '', confirmed: true };
const approval = {
  prompt: 'Name a kebab van in Oxford',
  answers: [{ name: 'Hassans', aliases: ['hassan'], tier: 'fresher' }, { name: 'Ahmeds', tier: 'dphil' }, { name: 'Hussains', tier: 'allsouls' }],
};
const allRows = async (table) => (await env.DB.prepare(`SELECT * FROM ${table}`).all()).results;

test('daily: seven different questions, fixed for the day', async () => {
  const [first, second] = await Promise.all([call('GET', '/api/daily'), call('GET', '/api/daily')]);
  assert.equal(first.data.questions.length, 7);
  assert.equal(new Set(first.data.questions.map((q) => q.id)).size, 7);
  assert.deepEqual(first.data, second.data);
});

test('a submission is stored with nothing about the sender', async () => {
  assert.equal((await call('POST', '/api/submissions', { body: { ...submission, email: 'me@example.com' } })).status, 201);
  const [row] = await allRows('submissions');
  assert.deepEqual(Object.keys(row).sort(), ['answers', 'created_on', 'id', 'note', 'prompt']);
  assert.ok(!JSON.stringify(row).match(/203\.0\.113\.7|example\.com/));
});

test('personal data and bot submissions are not stored', async () => {
  const leak = await call('POST', '/api/submissions', { body: { ...submission, note: 'mail jo@example.com' } });
  assert.equal(leak.status, 400);
  assert.ok(!leak.data.error.includes('jo@example.com'));
  await call('POST', '/api/submissions', { body: { ...submission, website: 'spam' } });
  assert.equal((await allRows('submissions')).length, 0);
});

test('submissions are invisible to the public and to the wrong password', async () => {
  await call('POST', '/api/submissions', { body: submission });
  for (const token of [undefined, 'wrong', 'secre', 'secret2']) {
    assert.equal((await call('GET', '/api/review/submissions', { token })).status, 401);
  }
  assert.equal((await call('GET', '/api/submissions')).status, 404);
  assert.ok(!JSON.stringify((await call('GET', '/api/daily')).data).includes('kebab'));
});

test('with no password configured, the review desk stays shut', async () => {
  const bindings = { ...env, REVIEW_TOKEN: undefined };
  assert.equal((await call('GET', '/api/review/submissions', { bindings })).status, 401);
  assert.equal((await call('GET', '/api/review/submissions', { bindings, token: 'undefined' })).status, 401);
});

test('approve: moves the edited question into the next new ride', async () => {
  await call('POST', '/api/submissions', { body: submission });
  const { data: [item] } = await call('GET', '/api/review/submissions', { token: 'secret' });
  assert.equal((await call('POST', `/api/review/submissions/${item.id}`, { token: 'secret', body: approval })).status, 200);
  assert.equal((await allRows('submissions')).length, 0);
  // Mark every other question as used yesterday: the new one must come up today.
  const { QUESTIONS } = await import('../src/questions.js');
  await env.DB.prepare('INSERT INTO daily VALUES (?, ?)').bind('2026-01-01', JSON.stringify(QUESTIONS)).run();
  const { data } = await call('GET', '/api/daily');
  assert.ok(data.questions.some((q) => q.prompt === approval.prompt));
});

test('approve: refuses bad ranks, clashing spellings and personal data', async () => {
  await call('POST', '/api/submissions', { body: submission });
  const { data: [item] } = await call('GET', '/api/review/submissions', { token: 'secret' });
  const attempt = (answers) => call('POST', `/api/review/submissions/${item.id}`, { token: 'secret', body: { ...approval, answers } });
  assert.equal((await attempt([...approval.answers, { name: 'X', tier: 'constructor' }])).status, 400);
  assert.equal((await attempt([...approval.answers, { name: 'HASSAN', tier: 'dphil' }])).status, 400);
  assert.equal((await attempt([...approval.answers, { name: 'jo@example.com', tier: 'dphil' }])).status, 400);
  assert.equal((await allRows('submissions')).length, 1);
});

test('reject: deletes the submission outright', async () => {
  await call('POST', '/api/submissions', { body: submission });
  const { data: [item] } = await call('GET', '/api/review/submissions', { token: 'secret' });
  await call('DELETE', `/api/review/submissions/${item.id}`, { token: 'secret' });
  assert.equal((await allRows('submissions')).length + (await allRows('community_questions')).length, 0);
});

test('scores: an anonymous tally with a sensible percentile', async () => {
  const date = oxfordDate();
  for (const points of [100, 200, 300]) await call('POST', '/api/scores', { body: { date, points } });
  const { data } = await call('POST', '/api/scores', { body: { date, points: 250 } });
  assert.equal(data.total, 4);
  assert.equal(data.below, 2);
  assert.equal(data.counts.reduce((a, b) => a + b), 4);
  for (const points of [-5, 705, 12, '100', null]) {
    assert.equal((await call('POST', '/api/scores', { body: { date, points } })).status, 400);
  }
  assert.equal((await call('POST', '/api/scores', { body: { date: '2020-01-01', points: 100 } })).status, 400);
});

test('colleges: averages appear only once three people have ridden', async () => {
  const date = oxfordDate();
  const join = (points, college = 'Keble') => call('POST', '/api/colleges', { body: { date, points, college } });
  await join(100);
  assert.deepEqual((await join(200)).data, { today: [], allTime: [] });
  const { data } = await join(300);
  assert.deepEqual(data.today, [{ college: 'Keble', riders: 3, average: 200 }]);
  assert.deepEqual((await call('GET', '/api/colleges')).data, data);
  assert.equal((await join(100, 'Trinity Hall')).status, 400);
  assert.equal((await join(101)).status, 400);
});

test('rate limits and malformed requests are handled', async () => {
  const bindings = { ...env, SUBMIT_LIMIT: { limit: async () => ({ success: false }) } };
  assert.equal((await call('POST', '/api/submissions', { body: submission, bindings })).status, 429);
  assert.equal((await call('POST', '/api/submissions', { body: null })).status, 400);
  assert.equal((await call('POST', '/api/scores', { body: null })).status, 400);
});
