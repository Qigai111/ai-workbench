CREATE TABLE IF NOT EXISTS release_reads (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  release_id INTEGER NOT NULL CHECK (release_id > 0)
);
