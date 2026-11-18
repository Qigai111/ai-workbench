CREATE TABLE usage_daily_sub2api (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  usage_date TEXT NOT NULL,
  requests INTEGER,
  total_tokens INTEGER,
  actual_cost INTEGER,
  currency TEXT,
  sampled_at TEXT NOT NULL,
  models_checked_on TEXT,
  models_sampled_at TEXT,
  PRIMARY KEY (account_id, usage_date)
);

CREATE TABLE usage_daily_model (
  account_id INTEGER NOT NULL,
  usage_date TEXT NOT NULL,
  model TEXT NOT NULL,
  requests INTEGER,
  total_tokens INTEGER,
  actual_cost INTEGER,
  currency TEXT,
  input_tokens INTEGER,
  output_tokens INTEGER,
  cache_creation_tokens INTEGER,
  cache_read_tokens INTEGER,
  sampled_at TEXT NOT NULL,
  PRIMARY KEY (account_id, usage_date, model),
  FOREIGN KEY (account_id, usage_date) REFERENCES usage_daily_sub2api(account_id, usage_date) ON DELETE CASCADE
);

CREATE TABLE usage_analytics_sync (
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  scanned_on TEXT NOT NULL
);
