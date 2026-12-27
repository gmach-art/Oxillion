import test from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS } from '../src/questions.js';
import {
  judge, normalise, editDistance, pickDaily, puzzleNumber, oxfordDate, rankFor, TIERS, ROUNDS, MAX_POINTS,
} from '../public/js/engine.js';

const byId = (id) => QUESTIONS.find((q) => q.id === id);
const verdict = (id, text) => {
  const result = judge(byId(id), text);
  return [result.status, result.answer?.name];
};

test('bank: ids are unique and every question is playable', () => {
  assert.equal(new Set(QUESTIONS.map((q) => q.id)).size, QUESTIONS.length);
  for (const q of QUESTIONS) {
    assert.ok(q.answers.length >= 8, `${q.id} has ${q.answers.length} answers`);
    assert.ok(q.answers.some((a) => a.tier === 'allsouls'), `${q.id} has no top answer`);
    assert.match(q.source, /^https:\/\/en\.wikipedia\.org\/wiki\//);
    assert.ok(!/NOT/.test(JSON.stringify(q)), q.id);
  }
});

test('bank: no spelling belongs to two answers of the same question', () => {
  const clashes = [];
  for (const q of QUESTIONS) {
    const owner = new Map();
    for (const a of q.answers) {
      for (const key of new Set([a.name, ...a.aliases].map(normalise))) {
        if (owner.has(key)) clashes.push(`${q.id}: "${key}" -> ${owner.get(key)} / ${a.name}`);
        owner.set(key, a.name);
      }
    }
  }
  assert.deepEqual(clashes, []);
});

test('bank: every listed spelling is accepted as its own answer', () => {
  for (const q of QUESTIONS) {
    for (const a of q.answers) {
      for (const form of [a.name, ...a.aliases]) {
        const result = judge(q, form.toUpperCase());
        assert.equal(result.answer?.name, a.name, `${q.id}: ${form}`);
        assert.equal(result.corrected, false, `${q.id}: ${form}`);
      }
    }
  }
});

test('judge: ignores case, punctuation, "the", "saint" and "college"', () => {
  assert.deepEqual(verdict('colleges', 'saint johns college'), ['hit', "St John's"]);
  assert.deepEqual(verdict('colleges', 'THE QUEENS'), ['hit', "The Queen's College"]);
  assert.deepEqual(verdict('writers', 'JRR Tolkien'), ['hit', 'J. R. R. Tolkien']);
  assert.deepEqual(verdict('writers', 'j.r.r. tolkien'), ['hit', 'J. R. R. Tolkien']);
  assert.deepEqual(verdict('twin-towns', 'wroclaw'), ['hit', 'Wrocław']);
});

test('judge: accepts small typos, asks about bigger ones, rejects the rest', () => {
  assert.deepEqual(verdict('colleges', 'baliol'), ['hit', 'Balliol']);
  assert.deepEqual(verdict('colleges', 'mansfeild'), ['hit', 'Mansfield']);
  assert.deepEqual(verdict('colleges', 'brazennoze'), ['suggest', 'Brasenose']);
  assert.deepEqual(verdict('colleges', 'gonville and caius'), ['miss', undefined]);
  assert.deepEqual(verdict('colleges', "st paul's"), ['miss', undefined]);
  assert.equal(verdict('colleges', '  ')[0], 'empty');
});

test('editDistance counts a swap as one edit', () => {
  assert.equal(editDistance('feild', 'field'), 1);
  assert.equal(editDistance('', 'abc'), 3);
});

test('ranks climb from Fresher to All Souls Alum', () => {
  assert.equal(rankFor(0).label, 'Fresher');
  assert.equal(rankFor(449).label, 'Tenured');
  assert.equal(rankFor(450).label, 'All Souls Alum');
  assert.equal(rankFor(MAX_POINTS).label, TIERS.at(-1).label);
});

test('daily: stable for a date, and no repeats until the pool runs out', () => {
  const ids = QUESTIONS.map((q) => q.id);
  assert.deepEqual(pickDaily(ids, '2027-01-05'), pickDaily(ids, '2027-01-05'));
  const lastUsed = {};
  const seen = [];
  for (let day = 1; day <= Math.floor(ids.length / ROUNDS); day++) {
    const date = `2027-01-0${day}`;
    for (const id of pickDaily(ids, date, lastUsed)) { seen.push(id); lastUsed[id] = date; }
  }
  assert.equal(new Set(seen).size, seen.length);
});

test('daily: the date rolls over at midnight in Oxford, including in BST', () => {
  assert.equal(oxfordDate(new Date('2027-06-30T23:30:00Z')), '2027-07-01');
  assert.equal(oxfordDate(new Date('2027-01-01T23:30:00Z')), '2027-01-01');
  assert.equal(puzzleNumber('2026-12-27'), 1);
  assert.equal(puzzleNumber('2027-01-03'), 8);
});
