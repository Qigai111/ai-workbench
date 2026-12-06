CREATE TABLE IF NOT EXISTS usage_daily_glm (
  account_id INTEGER NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  usage_date TEXT NOT NULL,
  requests INTEGER,
  total_tokens INTEGER,
  sampled_at TEXT NOT NULL,
  PRIMARY KEY (account_id, usage_date)
);

CREATE INDEX IF NOT EXISTS idx_usage_daily_glm_date ON usage_daily_glm(usage_date);
