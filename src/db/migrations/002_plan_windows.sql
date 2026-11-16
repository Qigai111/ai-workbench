-- Rolling 5h window percentage and reset time for plan-based adapters (opencodego, glmcoding)
ALTER TABLE usage_daily ADD COLUMN rolling_percent INTEGER;
ALTER TABLE usage_daily ADD COLUMN rolling_reset_at TEXT;
-- Weekly window
ALTER TABLE usage_daily ADD COLUMN weekly_percent INTEGER;
ALTER TABLE usage_daily ADD COLUMN weekly_reset_at TEXT;
-- Plan tier label (e.g. "Go", "Go Plus", "PRO")
ALTER TABLE usage_daily ADD COLUMN plan_tier TEXT;
