CREATE TABLE library_entries (
  id TEXT PRIMARY KEY,
  kind TEXT NOT NULL CHECK (kind IN ('link', 'prompt', 'template', 'skill', 'notice', 'release', 'status')),
  title TEXT NOT NULL,
  body TEXT NOT NULL,
  url TEXT NOT NULL,
  tags TEXT NOT NULL,
  tool TEXT NOT NULL,
  version TEXT NOT NULL,
  license TEXT NOT NULL,
  published_at TEXT,
  updated_at TEXT NOT NULL
);

CREATE INDEX library_entries_published ON library_entries(kind, published_at) WHERE published_at IS NOT NULL;
