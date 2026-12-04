CREATE TABLE IF NOT EXISTS ai_leaderboard_entries (
  category TEXT NOT NULL CHECK(category IN ('text', 'code', 'vision')),
  model_key TEXT NOT NULL,
  model_name TEXT NOT NULL,
  vendor TEXT NOT NULL DEFAULT '',
  license TEXT NOT NULL DEFAULT '',
  rank INTEGER NOT NULL,
  prev_rank INTEGER,
  score REAL,
  ci REAL,
  votes INTEGER,
  source_name TEXT NOT NULL DEFAULT '',
  fetched_at TEXT NOT NULL,
  PRIMARY KEY (category, model_key)
);

CREATE INDEX IF NOT EXISTS idx_ai_leaderboard_cat_rank
  ON ai_leaderboard_entries(category, rank ASC);

CREATE TABLE IF NOT EXISTS ai_model_releases (
  model_id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  vendor TEXT NOT NULL DEFAULT '',
  released_at TEXT NOT NULL,
  context_length INTEGER,
  prompt_price_per_m REAL,
  completion_price_per_m REAL,
  modalities TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  first_seen_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_model_releases_date
  ON ai_model_releases(released_at DESC);

CREATE TABLE IF NOT EXISTS ai_subscription_prices (
  slug TEXT PRIMARY KEY,
  service TEXT NOT NULL,
  plan_name TEXT NOT NULL,
  category TEXT NOT NULL CHECK(category IN ('chat', 'coding', 'multimodal', 'search')),
  source_type TEXT NOT NULL CHECK(source_type IN ('official', 'priceai_live', 'channel')),
  official_price_usd REAL,
  official_price_cny REAL,
  channel_low_cny REAL,
  channel_note TEXT NOT NULL DEFAULT '',
  billing_cycle TEXT NOT NULL DEFAULT '月付',
  network_hint TEXT NOT NULL DEFAULT '',
  payment_hint TEXT NOT NULL DEFAULT '',
  stock_status TEXT NOT NULL DEFAULT '',
  source_name TEXT NOT NULL DEFAULT '',
  source_url TEXT NOT NULL DEFAULT '',
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS ai_radar_sync_state (
  source_key TEXT PRIMARY KEY,
  source_label TEXT NOT NULL,
  last_attempt_at TEXT,
  last_ok_at TEXT,
  last_error TEXT NOT NULL DEFAULT '',
  item_count INTEGER NOT NULL DEFAULT 0
);
