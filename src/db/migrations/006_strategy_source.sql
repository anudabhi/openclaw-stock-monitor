-- Tag rows as LIVE (real NSE polling) or SIM (synthetic test scenario)
ALTER TABLE oi_signals   ADD COLUMN source TEXT NOT NULL DEFAULT 'LIVE';
ALTER TABLE paper_trades ADD COLUMN source TEXT NOT NULL DEFAULT 'LIVE';
