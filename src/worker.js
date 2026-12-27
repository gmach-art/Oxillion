import { QUESTIONS } from './questions.js';
import { validateSubmission, findPersonalData } from './privacy.js';
import { oxfordDate, pickDaily, puzzleNumber, normalise, TIER_BY_ID, MAX_POINTS, COLLEGES } from '../public/js/engine.js';

const MAX_PENDING = 500;
const MAX_BODY_BYTES = 32_000;

const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: {
    'content-type': 'application/json; charset=utf-8',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
  },
});
const fail = (status, error) => json({ error }, status);

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    try {
      if (pathname === '/api/daily' && request.method === 'GET') return await getDaily(env);
      if (pathname === '/api/scores' && request.method === 'POST') return await tallyScore(request, env);
      if (pathname === '/api/colleges' && request.method === 'GET') return json(await collegeBoard(env));
      if (pathname === '/api/colleges' && request.method === 'POST') return await joinCollege(request, env);
      if (pathname === '/api/submissions' && request.method === 'POST') return await submit(request, env);
      if (pathname.startsWith('/api/review/')) return await review(request, env, pathname);
      return fail(404, 'Not found');
    } catch (error) {
      if (error instanceof BadRequest) return fail(error.status, error.message);
      console.error(error.name); // never the message: it could echo submitted text
      return fail(500, 'Something went wrong');
    }
  },
};

class BadRequest extends Error {
  constructor(status, message) { super(message); this.status = status; }
}

async function readJson(request) {
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) throw new BadRequest(413, 'That is too long');
  try { return JSON.parse(text); } catch { throw new BadRequest(400, 'Invalid request'); }
}

/* ---- The day's seven questions ------------------------------------------ */

async function getDaily(env) {
  const date = oxfordDate();
  let row = await env.DB.prepare('SELECT questions FROM daily WHERE date = ?').bind(date).first();
  if (!row) {
    const [community, history] = await Promise.all([listCommunity(env), env.DB
      .prepare('SELECT date, questions FROM daily WHERE date < ? ORDER BY date DESC LIMIT 60').bind(date).all()]);
    const pool = new Map([...QUESTIONS, ...community].map((q) => [q.id, q]));
    const lastUsed = {};
    for (const day of history.results) {
      for (const q of JSON.parse(day.questions)) lastUsed[q.id] ??= day.date;
    }
    const chosen = pickDaily([...pool.keys()], date, lastUsed).map((id) => pool.get(id));
    // Two first visitors can race: the first insert wins and both read it back.
    await env.DB.prepare('INSERT OR IGNORE INTO daily (date, questions) VALUES (?, ?)')
      .bind(date, JSON.stringify(chosen)).run();
    row = await env.DB.prepare('SELECT questions FROM daily WHERE date = ?').bind(date).first();
  }
  return json({ date, number: puzzleNumber(date), questions: JSON.parse(row.questions) });
}

async function listCommunity(env) {
  const { results } = await env.DB
    .prepare('SELECT id, prompt, answers FROM community_questions ORDER BY approved_on DESC').all();
  return results.map((row) => ({ ...row, answers: JSON.parse(row.answers), source: null }));
}

/* ---- Anonymous score tally ----------------------------------------------- */

const BUCKETS = 28; // 25 points each

async function readScore(request, env) {
  const key = request.headers.get('cf-connecting-ip') ?? 'local';
  if (!(await env.SCORE_LIMIT.limit({ key })).success) throw new BadRequest(429, 'Slow down a moment, then try again.');
  const { date, points, college } = (await readJson(request)) ?? {};
  if (date !== oxfordDate()) throw new BadRequest(400, "That ride isn't today's");
  if (!Number.isInteger(points) || points < 0 || points > MAX_POINTS || points % 5) throw new BadRequest(400, 'Invalid score');
  return { date, points, college };
}

async function tallyScore(request, env) {
  const { date, points } = await readScore(request, env);
  await env.DB.prepare(`INSERT INTO scores (date, points, riders) VALUES (?, ?, 1)
    ON CONFLICT (date, points) DO UPDATE SET riders = riders + 1`).bind(date, points).run();
  const { results } = await env.DB.prepare('SELECT points, riders FROM scores WHERE date = ?').bind(date).all();

  const spread = { counts: Array(BUCKETS).fill(0), total: 0, below: 0 };
  for (const row of results) {
    spread.counts[Math.min(BUCKETS - 1, Math.floor(row.points / (MAX_POINTS / BUCKETS)))] += row.riders;
    spread.total += row.riders;
    if (row.points < points) spread.below += row.riders;
  }
  return json(spread);
}

/* ---- College leaderboard ------------------------------------------------- */

// Below this, an average could give away one person's score, so it stays hidden.
const MIN_RIDERS = 3;

async function joinCollege(request, env) {
  const { date, points, college } = await readScore(request, env);
  if (!COLLEGES.includes(college)) return fail(400, 'Pick a college from the list');
  await env.DB.prepare(`INSERT INTO college_scores (date, college, riders, points) VALUES (?, ?, 1, ?)
    ON CONFLICT (date, college) DO UPDATE SET riders = riders + 1, points = points + excluded.points`)
    .bind(date, college, points).run();
  return json(await collegeBoard(env));
}

async function collegeBoard(env) {
  const query = (where) => `SELECT college, SUM(riders) AS riders, ROUND(SUM(points) * 1.0 / SUM(riders)) AS average
    FROM college_scores ${where} GROUP BY college HAVING SUM(riders) >= ${MIN_RIDERS} ORDER BY average DESC, riders DESC, college`;
  const [today, allTime] = await env.DB.batch([
    env.DB.prepare(query('WHERE date = ?')).bind(oxfordDate()),
    env.DB.prepare(query('')),
  ]);
  return { today: today.results, allTime: allTime.results };
}

/* ---- Public submissions -------------------------------------------------- */

async function submit(request, env) {
  // The IP is only a transient rate-limit key; it is never stored or logged.
  const key = request.headers.get('cf-connecting-ip') ?? 'local';
  if (!(await env.SUBMIT_LIMIT.limit({ key })).success) return fail(429, 'Slow down a moment, then try again.');

  const body = await readJson(request);
  if (body?.website) return json({ ok: true }); // honeypot field: only bots fill it in
  const { value, error } = validateSubmission(body);
  if (error) return fail(400, error);

  const { pending } = await env.DB.prepare('SELECT COUNT(*) AS pending FROM submissions').first();
  if (pending >= MAX_PENDING) return fail(503, 'The review pile is full. Please try again another day.');

  await env.DB.prepare('INSERT INTO submissions (id, prompt, answers, note, created_on) VALUES (?, ?, ?, ?, ?)')
    .bind(crypto.randomUUID(), value.prompt, JSON.stringify(value.answers), value.note, oxfordDate()).run();
  return json({ ok: true }, 201);
}

/* ---- Review desk (token protected) --------------------------------------- */

async function isReviewer(request, env) {
  if (!env.REVIEW_TOKEN) return false;
  const given = request.headers.get('authorization')?.replace(/^Bearer /, '') ?? '';
  const [a, b] = await Promise.all([given, env.REVIEW_TOKEN].map(async (s) => new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)),
  )));
  return a.reduce((diff, byte, i) => diff | (byte ^ b[i]), 0) === 0; // constant time
}

async function review(request, env, pathname) {
  const key = request.headers.get('cf-connecting-ip') ?? 'local';
  if (!(await isReviewer(request, env))) {
    if (!(await env.REVIEW_LIMIT.limit({ key })).success) return fail(429, 'Too many attempts. Wait a minute.');
    return fail(401, 'Wrong review password');
  }

  const [, , , resource, id] = pathname.split('/');
  const route = `${request.method} ${resource}${id ? '/:id' : ''}`;
  switch (route) {
    case 'GET submissions': {
      const { results } = await env.DB.prepare('SELECT * FROM submissions ORDER BY created_on, id').all();
      return json(results.map((row) => ({ ...row, answers: JSON.parse(row.answers) })));
    }
    case 'POST submissions/:id': { // approve, with the reviewer's edits
      const question = validateApproval(await readJson(request));
      const exists = await env.DB.prepare('SELECT 1 FROM submissions WHERE id = ?').bind(id).first();
      if (!exists) return fail(404, 'That submission has already been dealt with');
      await env.DB.batch([
        env.DB.prepare('INSERT INTO community_questions (id, prompt, answers, approved_on) VALUES (?, ?, ?, ?)')
          .bind(`community-${id}`, question.prompt, JSON.stringify(question.answers), oxfordDate()),
        env.DB.prepare('DELETE FROM submissions WHERE id = ?').bind(id),
      ]);
      return json({ ok: true });
    }
    case 'DELETE submissions/:id': // reject: nothing is kept
      await env.DB.prepare('DELETE FROM submissions WHERE id = ?').bind(id).run();
      return json({ ok: true });
    case 'GET questions':
      return json(await listCommunity(env));
    case 'DELETE questions/:id':
      await env.DB.prepare('DELETE FROM community_questions WHERE id = ?').bind(id).run();
      return json({ ok: true });
    default:
      return fail(404, 'Not found');
  }
}

function validateApproval(body) {
  const prompt = String(body?.prompt ?? '').trim();
  const answers = (Array.isArray(body?.answers) ? body.answers : []).map((a) => ({
    name: String(a?.name ?? '').trim(),
    aliases: (Array.isArray(a?.aliases) ? a.aliases : []).map((s) => String(s).trim()).filter(Boolean),
    tier: a?.tier,
  })).filter((a) => a.name);

  if (!prompt || prompt.length > 160) throw new BadRequest(400, 'The question needs 1 to 160 characters');
  if (answers.length < 3) throw new BadRequest(400, 'Keep at least 3 answers');
  if (answers.some((a) => !Object.hasOwn(TIER_BY_ID, a.tier))) throw new BadRequest(400, 'Give every answer a rank');
  const names = answers.flatMap((a) => [...new Set([a.name, ...a.aliases].map(normalise))]);
  if (new Set(names).size !== names.length) throw new BadRequest(400, 'Two answers share the same spelling');
  const found = findPersonalData([prompt, ...answers.flatMap((a) => [a.name, ...a.aliases])].join('\n'));
  if (found) throw new BadRequest(400, `This still contains ${found}`);
  return { prompt, answers };
}
