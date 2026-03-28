# openclaw-stock-monitor

OpenClaw skill for monitoring the Indian stock market (NSE/BSE) via a web dashboard and Telegram notifications.

<div align="center">
  <table>
    <tr>
      <td align="center"><img src="market.png" width="320"/><br/><sub>Market Overview</sub></td>
      <td align="center"><img src="portfollio.png" width="320"/><br/><sub>Portfolio</sub></td>
      <td align="center"><img src="optionchain.png" width="320"/><br/><sub>Option Chain</sub></td>
    </tr>
    <tr>
      <td align="center"><img src="alert.png" width="320"/><br/><sub>Price Alerts</sub></td>
      <td align="center"><img src="broker.png" width="320"/><br/><sub>Brokers</sub></td>
      <td align="center"><img src="telgram.jpeg" width="320"/><br/><sub>Telegram</sub></td>
    </tr>
  </table>
</div>

## Features

- **Market Overview** — Live Nifty 50, Sensex, Bank Nifty, India VIX with top gainers/losers. Auto-refreshes every 60 seconds.
- **Option Chain** — Full NSE option chain for NIFTY, BANKNIFTY, FINNIFTY, MIDCPNIFTY, SENSEX. Shows ATM ± 25 strikes, PCR, Max Pain, IV, OI, OI change, volume.
- **Portfolio** — Track holdings with live P&L. Sync directly from Upstox broker account.
- **Price Alerts** — Set above/below price alerts. Fires via Telegram. History of sent alerts kept in DB.
- **Broker Integration** — Upstox connected via OAuth2. Holdings, positions, and orders accessible from the dashboard.
- **Telegram Digests** — Morning pre-open and evening close summaries sent automatically via cron.

## Tech Stack

| Layer | Tech |
|---|---|
| Runtime | Node.js 24+ (ES modules) |
| Web server | Express 5 |
| Database | SQLite via `better-sqlite3` (auto-migrations) |
| Market data | Yahoo Finance API (quotes), NSE via `stock-nse-india` (option chain) |
| Broker API | Upstox v2 (OAuth2) |
| Frontend | Vanilla JS SPA, Tailwind CSS Play CDN |
| Notifications | Telegram Bot API |

## Project Structure

```
openclaw-stock-monitor/
├── src/
│   ├── server.js                  # Express entry point
│   ├── app.js                     # Route mounting + SPA catch-all
│   ├── routes/
│   │   ├── market.js              # GET /api/market
│   │   ├── alerts.js              # CRUD /api/alerts
│   │   ├── portfolio.js           # CRUD /api/portfolio + Upstox sync
│   │   ├── optionchain.js         # GET /api/optionchain/:symbol
│   │   └── brokers.js             # OAuth flow + broker data endpoints
│   ├── services/
│   │   ├── market.js              # Re-exports from skills/stock-monitor/stock-data.js
│   │   ├── nse.js                 # NSE option chain (stock-nse-india wrapper)
│   │   └── broker/
│   │       ├── base.js            # Abstract BrokerAdapter class
│   │       ├── index.js           # Broker registry
│   │       ├── upstox.js          # Upstox v2 adapter (implemented)
│   │       └── zerodha.js         # Zerodha stub (planned)
│   ├── db/
│   │   ├── client.js              # SQLite singleton + auto-migration runner
│   │   ├── alerts.js              # alerts table queries
│   │   ├── portfolio.js           # portfolio table queries
│   │   ├── brokers.js             # broker_tokens table queries
│   │   └── migrations/
│   │       ├── 001_alerts.sql
│   │       ├── 002_portfolio.sql
│   │       ├── 003_alerts_fired_at.sql
│   │       └── 004_broker_tokens.sql
│   └── public/
│       ├── index.html             # SPA shell (sidebar + bottom nav)
│       ├── css/app.css            # Custom dark theme styles
│       └── js/
│           ├── router.js          # Client-side SPA router
│           ├── utils.js           # Shared UI helpers (inr, spin, statBox…)
│           └── pages/
│               ├── market.js      # Market overview page
│               ├── portfolio.js   # Portfolio page
│               ├── alerts.js      # Price alerts page
│               ├── optionchain.js # Option chain page
│               └── brokers.js     # Broker integrations page
├── skills/
│   └── stock-monitor/
│       ├── stock-data.js          # Yahoo Finance fetcher + market helpers
│       ├── telegram.js            # Telegram message sender
│       ├── morning-digest.js      # 9:00 AM IST cron — pre-open digest
│       ├── evening-digest.js      # 4:00 PM IST cron — market close summary
│       ├── price-alerts.js        # Alert check + CLI (add/list/remove)
│       ├── portfolio.js           # Portfolio P&L + CLI
│       └── fno-expiry.js          # F&O expiry reminders
├── data/
│   └── stock-monitor.db           # SQLite database (auto-created)
├── .env.example
├── docker-compose.yml
├── package.json
└── workspace.yml
```

## Setup

### 1. Install dependencies

```bash
pnpm install
```

### 2. Configure environment

Copy `.env.example` to `.env` and fill in values:

```env
# Telegram (required for digest + alert notifications)
TELEGRAM_BOT_TOKEN=your_bot_token_here
TELEGRAM_CHAT_ID=your_chat_id_here

# Upstox broker integration (optional)
UPSTOX_API_KEY=your_upstox_api_key
UPSTOX_API_SECRET=your_upstox_api_secret
UPSTOX_REDIRECT_URI=http://localhost:3001/auth/upstox/callback
```

Get Telegram bot token from [@BotFather](https://t.me/BotFather).
Get Upstox API key from [developer.upstox.com](https://developer.upstox.com/).

### 3. Run migrations

```bash
pnpm migrate
```

### 4. Start the server

```bash
pnpm dev      # development (auto-restart on file change)
pnpm start    # production
```

Dashboard available at `http://localhost:3001`.

## Upstox Integration

1. Create an app at [developer.upstox.com](https://developer.upstox.com/)
2. Set redirect URI to `http://localhost:3001/auth/upstox/callback`
3. Add `UPSTOX_API_KEY`, `UPSTOX_API_SECRET`, `UPSTOX_REDIRECT_URI` to `.env`
4. Go to **Brokers** page → click **Connect with Upstox**
5. After login, go to **Portfolio** → click **Sync from Upstox** to import holdings

> Upstox access tokens expire daily. Re-connect each trading day.

## API Endpoints

| Method | Path | Description |
|---|---|---|
| GET | `/api/market` | Indices, gainers, losers, market status |
| GET | `/api/market/quote/:symbol` | Single quote |
| GET | `/api/optionchain/:symbol?expiry=` | NSE option chain |
| GET | `/api/alerts` | Active price alerts |
| GET | `/api/alerts/history` | Fired alerts history |
| POST | `/api/alerts` | Create alert `{ symbol, targetPrice, direction }` |
| DELETE | `/api/alerts/:id` | Delete alert |
| GET | `/api/portfolio` | Holdings with live P&L |
| POST | `/api/portfolio` | Add/update holding `{ symbol, qty, buyPrice }` |
| DELETE | `/api/portfolio/:symbol` | Remove holding |
| POST | `/api/portfolio/sync/upstox` | Import holdings from Upstox |
| GET | `/api/brokers/status` | Broker connection status |
| GET | `/api/brokers/upstox/login` | Start Upstox OAuth flow |
| GET | `/api/brokers/upstox/holdings` | Raw Upstox holdings |
| GET | `/api/brokers/upstox/positions` | Intraday positions |
| GET | `/api/brokers/upstox/orders` | Today's orders |
| DELETE | `/api/brokers/upstox` | Disconnect Upstox |

## npm Scripts

```bash
pnpm dev        # Start server with --watch
pnpm start      # Start server
pnpm migrate    # Run pending DB migrations
pnpm morning    # Send morning digest to Telegram
pnpm evening    # Send evening digest to Telegram
pnpm alerts     # Run price alert check
pnpm portfolio  # Send portfolio P&L to Telegram
pnpm fno        # Send F&O expiry reminder
```

## Cron Schedule (workspace.yml)

| Job | Schedule | IST Time |
|---|---|---|
| Morning digest | `30 3 * * 1-5` | 9:00 AM Mon–Fri |
| Evening digest | `30 10 * * 1-5` | 4:00 PM Mon–Fri |
| Price alerts | `*/15 * * * *` | Every 15 min |
| F&O Wednesday warning | `30 9 * * 3` | 3:00 PM Wed |
| F&O Thursday morning | `30 3 * * 4` | 9:00 AM Thu |

## Indian Market Reference

- **NSE hours:** 9:15 AM – 3:30 PM IST, Monday–Friday
- **Pre-open:** 9:00 AM – 9:15 AM IST
- **F&O weekly expiry:** Every Thursday
- **F&O monthly expiry:** Last Thursday of the month
- **Settlement:** T+1
- **IST:** UTC + 5:30 (no DST)

## Symbol Format

| Exchange | Yahoo Finance suffix | Example |
|---|---|---|
| NSE equity | `.NS` | `RELIANCE.NS` |
| BSE equity | `.BO` | `RELIANCE.BO` |
| Nifty 50 | `%5ENSEI` | — |
| Sensex | `%5EBSESN` | — |
| Bank Nifty | `%5ENSEBANK` | — |

## Disclaimer

Data sourced from Yahoo Finance (15-min delayed) and NSE India.
For informational and educational purposes only. Not financial advice. Not SEBI registered.

## Author

Aruna Dabhi — Senior Full Stack Engineer
