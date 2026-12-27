-- No names, emails, IP addresses or other submitter details are stored anywhere.

CREATE TABLE IF NOT EXISTS submissions (
  id         TEXT PRIMARY KEY,
  prompt     TEXT NOT NULL,
  answers    TEXT NOT NULL,          -- JSON array of strings
  note       TEXT NOT NULL DEFAULT '',
  created_on TEXT NOT NULL           -- date only
);

CREATE TABLE IF NOT EXISTS community_questions (
  id          TEXT PRIMARY KEY,
  prompt      TEXT NOT NULL,
  answers     TEXT NOT NULL,         -- JSON array of { name, aliases, tier }
  approved_on TEXT NOT NULL
);

-- Each day's set is fixed the first time it is requested.
CREATE TABLE IF NOT EXISTS daily (
  date      TEXT PRIMARY KEY,
  questions TEXT NOT NULL            -- JSON array of full questions
);

-- Anonymous tally of finished rides, for the "better than" curve.
CREATE TABLE IF NOT EXISTS scores (
  date   TEXT NOT NULL,
  points INTEGER NOT NULL,
  riders INTEGER NOT NULL,
  PRIMARY KEY (date, points)
);

-- Running totals per college; never individual scores.
CREATE TABLE IF NOT EXISTS college_scores (
  date    TEXT NOT NULL,
  college TEXT NOT NULL,
  riders  INTEGER NOT NULL,
  points  INTEGER NOT NULL,
  PRIMARY KEY (date, college)
);
