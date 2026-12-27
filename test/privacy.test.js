import test from 'node:test';
import assert from 'node:assert/strict';
import { validateSubmission } from '../src/privacy.js';

const good = {
  prompt: 'Name a kebab van in Oxford',
  answers: "Hassan's\nAhmed's\nHussain's\nSolomon's",
  note: 'From three years of late nights',
  confirmed: true,
};

test('accepts an ordinary local-knowledge question', () => {
  const { value, error } = validateSubmission(good);
  assert.equal(error, undefined);
  assert.equal(value.answers.length, 4);
});

test('keeps only the question, answers and note', () => {
  const { value } = validateSubmission({ ...good, email: 'x', name: 'y' });
  assert.deepEqual(Object.keys(value), ['prompt', 'answers', 'note']);
});

test('allows years, bus numbers and dates', () => {
  const { error } = validateSubmission({ ...good, answers: '1249\n1264\n1314-1326\nBus 5\nU1' });
  assert.equal(error, undefined);
});

for (const [label, leak] of Object.entries({
  email: 'ask jo.bloggs@example.ac.uk',
  phone: 'ring 07700 900123',
  intlPhone: '+44 (0)1865 270000',
  handle: 'see @some_student',
  postcode: 'lives at OX1 4AL',
  sso: 'coll1234',
  link: 'www.example.org/list',
})) {
  test(`refuses a submission containing: ${label}`, () => {
    for (const field of ['prompt', 'answers', 'note']) {
      const { value, error } = validateSubmission({ ...good, [field]: `${good[field]}\n${leak}` });
      assert.equal(value, undefined, field);
      assert.match(error, /nothing has been saved/);
    }
  });
}

test('needs the no-private-details confirmation and enough answers', () => {
  assert.match(validateSubmission({ ...good, confirmed: false }).error, /confirm/);
  assert.match(validateSubmission({ ...good, answers: 'one\ntwo' }).error, /at least 3/);
  assert.ok(validateSubmission(null).error);
});
