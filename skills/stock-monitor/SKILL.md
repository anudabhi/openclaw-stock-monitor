---
name: stock-monitor
description: >
  Monitor Indian stock market (NSE/BSE) — send Nifty/Sensex levels, portfolio P&L,
  price alerts, and F&O expiry reminders via Telegram. Activate when user asks about
  stocks, market digest, portfolio, price alerts, or F&O expiry.
version: 1.0.0
author: AnuDabhi
openclaw:
  requires:
    env:
      - TELEGRAM_BOT_TOKEN
      - TELEGRAM_CHAT_ID
    bins:
      - node
primaryEnv: TELEGRAM_BOT_TOKEN
tags:
  - stocks
  - nse
  - bse
  - telegram
---

# Stock Monitor Skill

This skill monitors Indian stock markets (NSE/BSE) and sends updates via Telegram.

## What this skill can do

- Send morning pre-open digest with index levels and top movers
- Send evening close summary with market breadth and portfolio P&L
- Check and fire price alerts every 15 minutes during market hours
- Track portfolio holdings and calculate P&L
- Send F&O expiry reminders (Wednesday advance + Thursday day-of)

## Running scripts

```bash
# Morning digest (9:00 AM IST)
node skills/stock-monitor/morning-digest.js

# Evening digest (4:00 PM IST)
node skills/stock-monitor/evening-digest.js

# Check price alerts (runs every 15 min during market hours)
node skills/stock-monitor/price-alerts.js

# Add a price alert
node skills/stock-monitor/price-alerts.js add RELIANCE 3000 above
node skills/stock-monitor/price-alerts.js add TCS 3500 below

# List active alerts
node skills/stock-monitor/price-alerts.js list

# Remove an alert by ID
node skills/stock-monitor/price-alerts.js remove <id>

# Add portfolio holding
node skills/stock-monitor/portfolio.js add TCS 10 3800
node skills/stock-monitor/portfolio.js add INFY 20 1600

# List holdings
node skills/stock-monitor/portfolio.js list

# Remove holding
node skills/stock-monitor/portfolio.js remove TCS

# Show portfolio P&L and send to Telegram
node skills/stock-monitor/portfolio.js

# F&O expiry reminder
node skills/stock-monitor/fno-expiry.js
```

## Data files

- `data/portfolio.json` — your stock holdings (auto-created)
- `data/price-alerts.json` — active price alerts (auto-created)

## Market hours

NSE is open 9:15 AM – 3:30 PM IST, Monday–Friday.
F&O weekly expiry is every Thursday.
All cron schedules in workspace.yml use UTC (IST = UTC + 5:30).
