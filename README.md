# 🔭 LongTail Scout

**An AI agent that scouts the long tail of Solana tokens, so you don't have to.**

Built for the **Superteam Earn — Long Tail Hackathon (CoinGecko API × Solana)**,
**AI Agents** track.

**Demo video (under 3 minutes):** https://youtu.be/UXo-XZkRy7k

![LongTail Scout dashboard](screenshots/dashboard.png)

![Token verdict with Solana mint and Solscan link](screenshots/verdict.png)

![Ask the Scout](screenshots/ask-the-scout.png)

Thousands of Solana-ecosystem tokens sit in the long tail on CoinGecko.
Dashboards rank by market cap, so small tokens are only noticed after they
have already moved — or already rugged. LongTail Scout is an autonomous
agent that re-scans the long tail on an interval, scores every token with
transparent heuristics, flags what is heating up and what looks dangerous,
and explains every flag in plain language.

## How it works

The agent runs a continuous **Sense → Score → Decide → Report** loop:

1. **Sense** — CoinGecko API: Solana-ecosystem markets
   (`/coins/markets?category=solana-ecosystem`), trending searches
   (`/search/trending`), SOL price context, and per-token detail
   (`/coins/{id}`) on demand.
2. **Score** — a Scout Score (0–100) per long-tail token (market cap
   $50K–$250M; majors and stables excluded):
   - *Momentum* (0–40): 24h and 7d price change.
   - *Attention* (0–30): turnover — daily volume ÷ market cap, log-scaled.
   - *Stability* (0–30): starts at 30; penalties for extreme volatility,
     thin volume, being 95%+ below ATH, and micro-cap dust.
3. **Decide** — rank the tail, mark tokens **heating up** (momentum +
   attention together), collect risk flags, and watch a user watchlist —
   alerting when a watched token moves ≥5% between scans.
4. **Report** — a web dashboard plus an **"Ask the Scout"** natural-language
   box (`briefing`, `top gainers`, `riskiest`, `watch POPCAT`, any token
   name…). Every verdict shows its reasoning and, via the CoinGecko detail
   call, the token's **Solana mint address** with a one-click
   [Solscan](https://solscan.io) link to verify it on-chain.

Scoring is deterministic and auditable on purpose — re-run a scan and you
can see exactly why the agent flagged a token. The language layer is
rule-based intent matching, structured so an LLM can be plugged in later
without touching the agent core.

## How it uses Solana + CoinGecko

- **CoinGecko API** is the agent's only data source: markets, trending,
  prices, and coin detail (including the `platforms.solana` mint address).
- **Solana**: the scouted universe *is* the Solana ecosystem category;
  verdicts resolve each token to its Solana mint and link the Solscan
  explorer. No funds, no signing, no mainnet transactions — the Scout
  observes and advises only.

## Run it

Zero dependencies. Node ≥ 20.

```bash
node server.js          # http://localhost:8787
npm test                # smoke test against the live CoinGecko API
```

Copy `.env.example` to `.env` for configuration (no real keys in the repo).
Optional: a free CoinGecko **Demo** API key raises the rate limit —

```bash
COINGECKO_API_KEY=CG-... node server.js
```

Without a key the public free endpoints are used; the client caches
responses (2–5 min TTLs) and backs off on 429s, sized for the free tier.

Environment: `PORT` (default 8787), `SCAN_INTERVAL_MIN` (default 15).

## Layout

- `BRIEF.md` — the build brief (first commit of this repo)
- `server.js` — HTTP server, JSON API, autonomous scan loop
- `lib/agent.js` — the Scout: scoring, report, watchlist alerts, Ask-the-Scout
- `lib/coingecko.js` — CoinGecko client (cache, retry, optional demo key)
- `public/index.html` — dashboard UI
- `test/smoke.mjs` — live-API smoke test
- `DEMO_SCRIPT.md` — ≤3-minute demo video shot list + narration

## Data attribution

Market data is provided by the [CoinGecko API](https://www.coingecko.com/en/api)
and attributed in the app UI ("powered by the CoinGecko API") wherever it is
shown. Solana mint verification links point to the
[Solscan](https://solscan.io) explorer.

## Disclaimer

Heuristic research tool, not financial advice. Scores are transparent
rules over public market data — always verify on-chain (that's why every
verdict carries a Solscan link).

MIT licensed.
