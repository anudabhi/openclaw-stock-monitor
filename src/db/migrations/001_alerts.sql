CREATE TABLE IF NOT EXISTS alerts (
  id          TEXT    PRIMARY KEY,
  symbol      TEXT    NOT NULL,
  target_price REAL   NOT NULL,
  direction   TEXT    NOT NULL CHECK(direction IN ('above', 'below')),
  created_at  INTEGER NOT NULL DEFAULT (unixepoch())
);
