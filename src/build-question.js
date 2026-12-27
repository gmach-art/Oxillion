import { TIERS } from '../public/js/engine.js';

/** Turn a compact bank entry into the { id, prompt, source, answers[] } the game uses. */
export function buildQuestion(entry) {
  const answers = [];
  for (const tier of TIERS) {
    for (const item of (entry[tier.id] ?? '').split(';')) {
      const [name, ...aliases] = item.split('|').map((part) => part.trim()).filter(Boolean);
      if (name) answers.push({ name, aliases, tier: tier.id });
    }
  }
  return { id: entry.id, prompt: entry.prompt, source: entry.source, answers };
}
