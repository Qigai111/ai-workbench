CREATE TABLE IF NOT EXISTS accounts (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('relay', 'official')),
  adapter TEXT NOT NULL DEFAULT 'manual',
  base_url TEXT,
  currency TEXT NOT NULL DEFAULT 'USD',
  quota_per_unit INTEGER,
  site_timezone TEXT NOT NULL DEFAULT 'Asia/Shanghai',
  archived_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS credentials (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('account_token', 'model_key')),
  ciphertext TEXT NOT NULL,
  key_version INTEGER NOT NULL DEFAULT 1,
  hint TEXT NOT NULL,
  capabilities_json TEXT NOT NULL DEFAULT '{}',
  last_ok_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS usage_daily (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  usage_date TEXT NOT NULL,
  consumed_quota INTEGER,
  balance_quota INTEGER,
  plan_remaining_quota INTEGER,
  plan_reset_at TEXT,
  source TEXT NOT NULL DEFAULT 'unknown',
  status TEXT NOT NULL DEFAULT 'unknown',
  updated_at TEXT NOT NULL,
  PRIMARY KEY (account_id, usage_date)
);

CREATE TABLE IF NOT EXISTS usage_samples (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  sampled_at TEXT NOT NULL,
  balance_quota INTEGER,
  used_quota INTEGER
);
CREATE INDEX IF NOT EXISTS usage_samples_account_time ON usage_samples(account_id, sampled_at);

CREATE TABLE IF NOT EXISTS sync_runs (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  trigger TEXT NOT NULL,
  started_at TEXT NOT NULL,
  finished_at TEXT,
  status TEXT NOT NULL,
  error_message TEXT,
  capabilities_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE IF NOT EXISTS sync_locks (
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sync_requests (
  id INTEGER PRIMARY KEY,
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  requested_at TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'queued',
  finished_at TEXT,
  result_message TEXT
);
CREATE INDEX IF NOT EXISTS sync_requests_status ON sync_requests(status, requested_at);

CREATE TABLE IF NOT EXISTS subscriptions (
  id INTEGER PRIMARY KEY,
  account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  name TEXT NOT NULL,
  price_minor INTEGER NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  billing_cycle TEXT NOT NULL DEFAULT 'monthly',
  renew_date TEXT,
  auto_renew INTEGER NOT NULL DEFAULT 1,
  manual_used TEXT NOT NULL DEFAULT '',
  manual_updated_at TEXT,
  notes TEXT NOT NULL DEFAULT '',
  archived_at TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS tasks (
  id INTEGER PRIMARY KEY,
  title TEXT NOT NULL,
  type TEXT NOT NULL CHECK (type IN ('deadline', 'weekly')),
  due_date TEXT,
  due_time TEXT,
  weekdays_json TEXT NOT NULL DEFAULT '[]',
  priority INTEGER NOT NULL DEFAULT 2 CHECK (priority BETWEEN 1 AND 3),
  notes TEXT NOT NULL DEFAULT '',
  paused INTEGER NOT NULL DEFAULT 0,
  archived_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS tasks_due_date ON tasks(type, due_date, archived_at);

CREATE TABLE IF NOT EXISTS task_occurrences (
  task_id INTEGER NOT NULL REFERENCES tasks(id) ON DELETE CASCADE,
  occurrence_date TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('done', 'skipped')),
  done_at TEXT NOT NULL,
  PRIMARY KEY (task_id, occurrence_date)
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS _migrations (
  name TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL
);
