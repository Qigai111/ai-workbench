ALTER TABLE subscriptions RENAME COLUMN price_minor TO legacy_price_minor;
ALTER TABLE subscriptions ADD COLUMN price_minor INTEGER;
ALTER TABLE subscriptions ADD COLUMN pricing_updated_at TEXT;
UPDATE subscriptions SET price_minor = NULLIF(legacy_price_minor, 0);
ALTER TABLE subscriptions DROP COLUMN legacy_price_minor;
