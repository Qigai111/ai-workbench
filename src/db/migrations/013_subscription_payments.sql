ALTER TABLE cash_entries ADD COLUMN subscription_id INTEGER REFERENCES subscriptions(id) ON DELETE SET NULL;

UPDATE cash_entries
SET subscription_id = (
  SELECT MIN(id) FROM subscriptions WHERE name = cash_entries.title
  HAVING COUNT(*) = 1
)
WHERE kind = 'subscription';

CREATE INDEX cash_entries_subscription ON cash_entries(subscription_id);
