CREATE TABLE IF NOT EXISTS site_ai_config (
  id INTEGER PRIMARY KEY CHECK (id = 1),
  enabled INTEGER NOT NULL DEFAULT 0,
  base_url TEXT NOT NULL DEFAULT '',
  api_key_enc TEXT,
  api_key_hint TEXT NOT NULL DEFAULT '',
  model TEXT NOT NULL DEFAULT '',
  daily_user_limit INTEGER NOT NULL DEFAULT 20,
  updated_at TEXT NOT NULL,
  updated_by INTEGER REFERENCES users(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS site_ai_usage (
  user_id INTEGER NOT NULL,
  usage_date TEXT NOT NULL,
  feature TEXT NOT NULL CHECK (feature IN ('advisor', 'extract', 'spend_review', 'news_summary', 'test')),
  calls INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, usage_date, feature)
);

CREATE TABLE IF NOT EXISTS site_ai_cache (
  feature TEXT NOT NULL,
  cache_key TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  model TEXT NOT NULL,
  created_at TEXT NOT NULL,
  expires_at_ms INTEGER NOT NULL,
  PRIMARY KEY (feature, cache_key)
);

CREATE INDEX IF NOT EXISTS site_ai_cache_expiry ON site_ai_cache(expires_at_ms);

CREATE TABLE IF NOT EXISTS news_sources (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category TEXT NOT NULL CHECK (category IN ('model_release', 'tech_news')),
  url TEXT NOT NULL UNIQUE,
  enabled INTEGER NOT NULL DEFAULT 1,
  is_builtin INTEGER NOT NULL DEFAULT 0,
  last_fetched_at TEXT,
  last_ok_at TEXT,
  last_error TEXT,
  consecutive_failures INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS news_items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  source_id INTEGER NOT NULL REFERENCES news_sources(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK (category IN ('model_release', 'tech_news')),
  external_id TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  title_zh TEXT NOT NULL DEFAULT '',
  url TEXT NOT NULL,
  published_at TEXT NOT NULL,
  fetched_at TEXT NOT NULL,
  raw_excerpt TEXT NOT NULL DEFAULT '',
  ai_summary TEXT NOT NULL DEFAULT '',
  ai_tags TEXT NOT NULL DEFAULT '',
  ai_status TEXT NOT NULL DEFAULT 'pending' CHECK (ai_status IN ('pending', 'done', 'skipped', 'error')),
  pinned INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS news_items_cat_time ON news_items(category, pinned DESC, published_at DESC);
CREATE INDEX IF NOT EXISTS news_items_pending ON news_items(ai_status, fetched_at DESC);
