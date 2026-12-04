CREATE TABLE IF NOT EXISTS user_invites (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  token_hash TEXT NOT NULL UNIQUE,
  note TEXT NOT NULL DEFAULT '',
  max_uses INTEGER NOT NULL DEFAULT 1,
  used_count INTEGER NOT NULL DEFAULT 0,
  expires_at INTEGER NOT NULL,
  revoked_at TEXT,
  created_by INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_user_invites_expiry ON user_invites(expires_at);

DELETE FROM news_sources WHERE is_builtin = 1 AND url <> 'https://daily.juya.uk/rss.xml';

INSERT OR IGNORE INTO news_sources (name, category, url, enabled, is_builtin, created_at)
VALUES ('橘鸦 AI 早报', 'tech_news', 'https://daily.juya.uk/rss.xml', 1, 1, datetime('now'));

INSERT OR REPLACE INTO identity_meta(key, value) VALUES ('news_sources_seeded_v2', '1');
