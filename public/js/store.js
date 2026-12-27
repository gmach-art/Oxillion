// Remembers the ride, best score, college and sound setting in this browser only.
// Private browsing can make localStorage throw, in which case nothing is kept.

export const store = {
  get(key) {
    try { return JSON.parse(localStorage.getItem(`oxillion-${key}`)); } catch { return null; }
  },
  set(key, value) {
    try { localStorage.setItem(`oxillion-${key}`, JSON.stringify(value)); } catch { /* not kept */ }
  },
};
