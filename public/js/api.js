async function call(path, options) {
  let response;
  try {
    response = await fetch(path, options);
  } catch {
    throw new Error('No connection. Check your signal and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error ?? 'Something went wrong. Please try again.');
  return data;
}

const post = (path, body) => call(path, {
  method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
});

export const api = {
  daily: () => call('/api/daily'),
  /** Adds an anonymous score to today's tally and returns the spread. */
  score: (date, points) => post('/api/scores', { date, points }),
  submitQuestion: (question) => post('/api/submissions', question),
};
