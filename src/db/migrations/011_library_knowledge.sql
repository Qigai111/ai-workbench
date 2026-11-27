-- SQLite requires a table rebuild to extend the allowed entry kinds.
CREATE TABLE library_entries_v11 (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('link', 'prompt', 'template', 'skill', 'case', 'guide', 'channel', 'notice', 'release', 'status')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  url TEXT NOT NULL,
  tags TEXT NOT NULL,
  tool TEXT NOT NULL,
  version TEXT NOT NULL,
  license TEXT NOT NULL,
  task TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  channel TEXT NOT NULL DEFAULT '',
  outcome TEXT NOT NULL DEFAULT '',
  prompt_example TEXT NOT NULL DEFAULT '',
  pricing TEXT NOT NULL DEFAULT '',
  region TEXT NOT NULL DEFAULT '',
  published_at TEXT,
  updated_at TEXT NOT NULL
);

INSERT INTO library_entries_v11(id, kind, title, body, url, tags, tool, version, license, published_at, updated_at)
SELECT id, kind, title, body, url, tags, tool, version, license, published_at, updated_at FROM library_entries;

DROP TABLE library_entries;
ALTER TABLE library_entries_v11 RENAME TO library_entries;
CREATE INDEX library_entries_published ON library_entries(kind, published_at) WHERE published_at IS NOT NULL;
