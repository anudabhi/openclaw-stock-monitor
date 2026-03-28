CREATE TABLE IF NOT EXISTS broker_tokens (
  broker       TEXT    PRIMARY KEY,
  access_token TEXT    NOT NULL,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch())
);
