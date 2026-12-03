CREATE TABLE IF NOT EXISTS shared_quota_pools (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  provider TEXT NOT NULL DEFAULT 'antigravity',
  currency TEXT NOT NULL DEFAULT 'USD',
  cny_rate REAL NOT NULL DEFAULT 6.7,
  created_by INTEGER REFERENCES users(id) ON DELETE SET NULL,
  archived_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS shared_quota_members (
  pool_id INTEGER NOT NULL REFERENCES shared_quota_pools(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
  token_hash TEXT UNIQUE,
  token_expires_at INTEGER,
  last_synced_at TEXT,
  last_device_id TEXT,
  joined_at TEXT NOT NULL,
  PRIMARY KEY (pool_id, user_id)
);

CREATE INDEX IF NOT EXISTS shared_quota_members_user ON shared_quota_members(user_id);

CREATE TABLE IF NOT EXISTS shared_quota_cycles (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  pool_id INTEGER NOT NULL REFERENCES shared_quota_pools(id) ON DELETE CASCADE,
  model_pool TEXT NOT NULL CHECK (model_pool IN ('gemini', 'claude', 'argon')),
  window_kind TEXT NOT NULL CHECK (window_kind IN ('5h', 'weekly')),
  cycle_start_ms INTEGER NOT NULL,
  reset_at_ms INTEGER NOT NULL,
  remaining_pct REAL NOT NULL,
  used_pct REAL NOT NULL,
  source_user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  source_device_id TEXT,
  sampled_at TEXT NOT NULL,
  sampled_at_ms INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS shared_quota_cycles_lookup
  ON shared_quota_cycles(pool_id, model_pool, window_kind, reset_at_ms DESC, sampled_at_ms DESC);

CREATE TABLE IF NOT EXISTS shared_quota_buckets (
  pool_id INTEGER NOT NULL REFERENCES shared_quota_pools(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  bucket_start_ms INTEGER NOT NULL,
  model_pool TEXT NOT NULL CHECK (model_pool IN ('gemini', 'claude', 'argon')),
  model TEXT NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  cache_read_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  cost_usd REAL NOT NULL DEFAULT 0,
  client_cost_usd REAL NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (pool_id, user_id, device_id, bucket_start_ms, model_pool, model)
);

CREATE INDEX IF NOT EXISTS shared_quota_buckets_window
  ON shared_quota_buckets(pool_id, model_pool, bucket_start_ms);

CREATE INDEX IF NOT EXISTS shared_quota_buckets_pool_time
  ON shared_quota_buckets(pool_id, bucket_start_ms);
