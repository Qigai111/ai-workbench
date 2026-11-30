CREATE TABLE IF NOT EXISTS published_shares (
  entry_id TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS published_shares_user ON published_shares(user_id);

CREATE TABLE IF NOT EXISTS identity_meta (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
