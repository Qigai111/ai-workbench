CREATE TABLE sub2api_usage (
  account_id INTEGER PRIMARY KEY REFERENCES accounts(id) ON DELETE CASCADE,
  snapshot_json TEXT,
  status TEXT NOT NULL CHECK (status IN ('ok', 'partial', 'error')),
  sampled_at TEXT
);
