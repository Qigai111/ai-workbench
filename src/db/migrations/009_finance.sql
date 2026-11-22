ALTER TABLE subscriptions ADD COLUMN included_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL;
ALTER TABLE subscriptions ADD COLUMN terms_updated_at TEXT;

CREATE TABLE subscription_terms (
  subscription_id INTEGER NOT NULL REFERENCES subscriptions(id) ON DELETE CASCADE,
  effective_on TEXT NOT NULL,
  price_minor INTEGER,
  currency TEXT NOT NULL,
  billing_cycle TEXT NOT NULL,
  auto_renew INTEGER NOT NULL,
  renew_date TEXT,
  included_account_id INTEGER REFERENCES accounts(id) ON DELETE SET NULL,
  PRIMARY KEY (subscription_id, effective_on)
);

INSERT INTO subscription_terms (subscription_id, effective_on, price_minor, currency, billing_cycle, auto_renew, renew_date)
SELECT id, date(COALESCE(pricing_updated_at, created_at), '+8 hours'), price_minor, currency, billing_cycle, auto_renew, renew_date
FROM subscriptions;

CREATE TRIGGER subscription_terms_insert AFTER INSERT ON subscriptions BEGIN
  INSERT INTO subscription_terms VALUES (NEW.id, date(NEW.created_at, '+8 hours'), NEW.price_minor, NEW.currency,
    NEW.billing_cycle, NEW.auto_renew, NEW.renew_date, NEW.included_account_id);
END;

CREATE TRIGGER subscription_terms_update AFTER UPDATE ON subscriptions
WHEN NEW.price_minor IS NOT OLD.price_minor OR NEW.currency IS NOT OLD.currency
  OR NEW.billing_cycle IS NOT OLD.billing_cycle OR NEW.auto_renew IS NOT OLD.auto_renew
  OR NEW.renew_date IS NOT OLD.renew_date OR NEW.included_account_id IS NOT OLD.included_account_id
BEGIN
  INSERT INTO subscription_terms VALUES (NEW.id, date(COALESCE(NEW.terms_updated_at, 'now'), '+8 hours'), NEW.price_minor, NEW.currency,
    NEW.billing_cycle, NEW.auto_renew, NEW.renew_date, NEW.included_account_id)
  ON CONFLICT (subscription_id, effective_on) DO UPDATE SET price_minor = excluded.price_minor,
    currency = excluded.currency, billing_cycle = excluded.billing_cycle, auto_renew = excluded.auto_renew,
    renew_date = excluded.renew_date, included_account_id = excluded.included_account_id;
END;

CREATE TABLE monthly_budgets (
  month TEXT NOT NULL,
  currency TEXT NOT NULL,
  limit_minor INTEGER NOT NULL CHECK (limit_minor > 0),
  PRIMARY KEY (month, currency)
);

CREATE TABLE cash_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  paid_on TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('subscription', 'topup', 'refund', 'other')),
  title TEXT NOT NULL,
  currency TEXT NOT NULL,
  amount_minor INTEGER NOT NULL CHECK (amount_minor > 0)
);

CREATE INDEX cash_entries_paid_on ON cash_entries(paid_on);
