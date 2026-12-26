CREATE TABLE secrets (
  id_hash TEXT PRIMARY KEY NOT NULL CHECK (length(id_hash) = 64),
  payload TEXT NOT NULL CHECK (length(payload) BETWEEN 39 AND 10960),
  expires_at INTEGER NOT NULL
);
CREATE INDEX secrets_expiry ON secrets (expires_at);
