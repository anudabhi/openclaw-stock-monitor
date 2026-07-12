-- OI buildup classification log (audit trail of near-ATM strike signals)
CREATE TABLE IF NOT EXISTS oi_signals (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  expiry       TEXT    NOT NULL,
  strike       REAL    NOT NULL,
  option_type  TEXT    NOT NULL,
  buildup      TEXT    NOT NULL,
  oi           INTEGER NOT NULL,
  oi_chg       INTEGER NOT NULL,
  ltp          REAL    NOT NULL,
  price_chg    REAL    NOT NULL,
  created_at   INTEGER NOT NULL DEFAULT (unixepoch())
);
CREATE INDEX IF NOT EXISTS idx_oi_signals_created ON oi_signals(created_at);

-- Paper trades opened/closed by the NIFTY strategy engine
CREATE TABLE IF NOT EXISTS paper_trades (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  expiry        TEXT    NOT NULL,
  strike        REAL    NOT NULL,
  option_type   TEXT    NOT NULL,
  signal        TEXT    NOT NULL,
  qty           INTEGER NOT NULL,
  entry_price   REAL    NOT NULL,
  entry_time    INTEGER NOT NULL,
  exit_price    REAL,
  exit_time     INTEGER,
  exit_reason   TEXT,
  pnl           REAL,
  status        TEXT    NOT NULL DEFAULT 'OPEN'
);
CREATE INDEX IF NOT EXISTS idx_paper_trades_status ON paper_trades(status);