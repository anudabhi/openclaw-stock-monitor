CREATE TABLE IF NOT EXISTS portfolio (
  symbol     TEXT    PRIMARY KEY,
  qty        REAL    NOT NULL,
  buy_price  REAL    NOT NULL,
  updated_at INTEGER NOT NULL DEFAULT (unixepoch())
);
