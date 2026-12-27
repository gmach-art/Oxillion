// Submissions must never carry personal data. Anything that looks like a
// contact detail or identifier is refused outright and is not stored or logged.

const PATTERNS = [
  ['an email address', /[^\s@]+@[^\s@]+\.[^\s@]+/],
  ['a web link', /\b(?:https?:\/\/|www\.)\S+|\b[a-z0-9-]+\.(?:com|co\.uk|ac\.uk|org|net|io|me)\b/i],
  ['a social media handle', /(?:^|\s)@[a-z0-9_.]{2,}/i],
  ['a phone, card or ID number', /(?:\d[ ().-]{0,2}){9,}/],
  ['a postcode', /\b[a-z]{1,2}\d[a-z\d]?\s?\d[a-z]{2}\b/i],
  ['a National Insurance number', /\b[a-z]{2}\s?\d{2}\s?\d{2}\s?\d{2}\s?[a-d]\b/i],
  ['an Oxford single sign-on', /\b[a-z]{4}\d{4}\b/i],
];

/** Returns a description of the first personal-data match, or null if clean. */
export function findPersonalData(text) {
  return PATTERNS.find(([, pattern]) => pattern.test(text))?.[0] ?? null;
}

const LIMITS = { prompt: [12, 140], answers: [3, 60], answer: [1, 80], note: [0, 300] };

const clean = (value) => (typeof value === 'string' ? value : '')
  .replace(/[\u0000-\u0009\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e]/g, ' ')
  .trim();

/** Validate a raw submission. Returns { value } or { error }. */
export function validateSubmission(body) {
  const prompt = clean(body?.prompt).replace(/\s+/g, ' ');
  const note = clean(body?.note);
  const answers = [...new Set(
    clean(body?.answers).split('\n').map((line) => line.replace(/\s+/g, ' ').trim()).filter(Boolean),
  )];

  if (prompt.length < LIMITS.prompt[0]) return { error: 'Give the question a little more detail.' };
  if (prompt.length > LIMITS.prompt[1]) return { error: `Keep the question under ${LIMITS.prompt[1]} characters.` };
  if (answers.length < LIMITS.answers[0]) return { error: `Add at least ${LIMITS.answers[0]} answers, one per line.` };
  if (answers.length > LIMITS.answers[1]) return { error: `That's plenty: ${LIMITS.answers[1]} answers at most.` };
  if (answers.some((a) => a.length > LIMITS.answer[1])) return { error: `Keep each answer under ${LIMITS.answer[1]} characters.` };
  if (note.length > LIMITS.note[1]) return { error: `Keep the note under ${LIMITS.note[1]} characters.` };
  if (body?.confirmed !== true) return { error: 'Please confirm there are no private details in your question.' };

  const found = findPersonalData([prompt, ...answers, note].join('\n'));
  if (found) return { error: `That looks like it contains ${found}. Take it out and try again; nothing has been saved.` };

  return { value: { prompt, answers, note } };
}
