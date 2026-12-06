CREATE TABLE IF NOT EXISTS ai_survey_responses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  student_id TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  monthly_spend TEXT NOT NULL CHECK(monthly_spend IN ('free_0', '1_30', '31_100', '101_200', '201_500', '500_plus')),
  models_json TEXT NOT NULL,
  other_model TEXT NOT NULL DEFAULT '',
  willing_to_maintain TEXT NOT NULL CHECK(willing_to_maintain IN ('yes', 'maybe', 'no')),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_ai_survey_updated_id ON ai_survey_responses(updated_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_ai_survey_maintain ON ai_survey_responses(willing_to_maintain, id DESC);
