CREATE TABLE IF NOT EXISTS kitchens (
    owner text PRIMARY KEY,
    version bigint NOT NULL DEFAULT 0,
    book jsonb NOT NULL DEFAULT '{"recipes":[],"checked":[]}'
);
CREATE TABLE IF NOT EXISTS sessions (
    token text PRIMARY KEY,
    owner text NOT NULL REFERENCES kitchens(owner) ON DELETE CASCADE,
    expires timestamptz NOT NULL DEFAULT now() + interval '7 days'
);
CREATE INDEX IF NOT EXISTS expiry ON sessions(expires);
