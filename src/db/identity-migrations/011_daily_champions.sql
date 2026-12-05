-- Create daily champions table
CREATE TABLE IF NOT EXISTS daily_champions (
  date TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  quote TEXT,
  created_at TEXT NOT NULL
);

-- Create unique index on user_id to ensure one champion per user at a time
CREATE UNIQUE INDEX IF NOT EXISTS idx_daily_champions_user ON daily_champions(user_id);
