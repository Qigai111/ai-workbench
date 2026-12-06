CREATE TABLE IF NOT EXISTS codex_usage_daily (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  device_id TEXT NOT NULL,
  usage_date TEXT NOT NULL,
  model TEXT NOT NULL,
  requests INTEGER NOT NULL DEFAULT 0,
  input_tokens INTEGER NOT NULL DEFAULT 0,
  cached_input_tokens INTEGER NOT NULL DEFAULT 0,
  output_tokens INTEGER NOT NULL DEFAULT 0,
  reasoning_output_tokens INTEGER NOT NULL DEFAULT 0,
  total_tokens INTEGER NOT NULL DEFAULT 0,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, device_id, usage_date, model)
);

CREATE INDEX IF NOT EXISTS codex_usage_daily_date ON codex_usage_daily(usage_date, user_id);
CREATE INDEX IF NOT EXISTS codex_usage_daily_user_date ON codex_usage_daily(user_id, usage_date);
