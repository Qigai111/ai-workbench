CREATE TABLE codex_connectors (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  mode TEXT NOT NULL CHECK (mode IN ('mock', 'local')),
  token_hash TEXT UNIQUE,
  expires_at INTEGER,
  event_id TEXT,
  sampled_at TEXT,
  report_json TEXT,
  PRIMARY KEY (user_id, mode)
);
