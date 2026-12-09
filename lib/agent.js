// LongTail Scout — the agent core.
//
// Loop: SENSE (CoinGecko API) -> SCORE (transparent heuristics) ->
// DECIDE (rank, flag, watch) -> REPORT (plain language, every flag
// carries its reason). Deterministic on purpose: a judge can re-run a
// scan and audit exactly why the agent flagged a token.

import * as cg from "./coingecko.js";

// Majors and stable/wrapped assets are not "long tail" — the Scout
// ignores them and watches everything underneath.
const EXCLUDED_SYMBOLS = new Set([
  "SOL", "USDT", "USDC", "WSOL", "WETH", "WBTC", "DAI", "PYUSD",
  "USDS", "JITOSOL", "MSOL", "BNSOL", "JUPSOL", "STETH", "WSTETH",
]);
const LONG_TAIL_MAX_MCAP = 250_000_000; // under $250M = long tail
const LONG_TAIL_MIN_MCAP = 50_000;      // below this is dust

const state = {
  lastScanAt: null,
  universe: [],        // scored tokens from the latest scan
  sol: null,           // SOL price context
  trendingIds: new Set(),
  watchlist: new Set(),// coin ids
  lastPrices: new Map(),
  alerts: [],          // { at, text }
  log: [],             // { at, text }
};

function log(text) {
  state.log.unshift({ at: new Date().toISOString(), text });
  state.log = state.log.slice(0, 100);
}

function alert(text) {
  state.alerts.unshift({ at: new Date().toISOString(), text });
  state.alerts = state.alerts.slice(0, 50);
  log(`ALERT: ${text}`);
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const fmtUsd = (n) =>
  n == null ? "n/a" : "$" + n.toLocaleString("en-US", { maximumFractionDigits: n < 1 ? 6 : 2 });
const fmtPct = (n) => (n == null ? "n/a" : `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`);

/** Score one market row. Returns the token plus score, flags, reasons. */
export function scoreToken(m) {
  const ch24 = m.price_change_percentage_24h_in_currency ?? m.price_change_percentage_24h ?? 0;
  const ch7d = m.price_change_percentage_7d_in_currency ?? 0;
  const turnover = m.market_cap > 0 ? m.total_volume / m.market_cap : 0;

  // Momentum: 0..40
  const momentum = clamp((clamp(ch24, -30, 30) + 30) / 60, 0, 1) * 20 +
                   clamp((clamp(ch7d, -50, 50) + 50) / 100, 0, 1) * 20;
  // Turnover (attention): 0..30, log-scaled so 1.0x daily turnover saturates.
  const attention = clamp(Math.log10(1 + turnover * 20) / Math.log10(21), 0, 1) * 30;
  // Stability: starts at 30, penalties subtract.
  let stability = 30;
  const flags = [];
  if (Math.abs(ch24) > 40) { stability -= 12; flags.push(`extreme 24h volatility (${fmtPct(ch24)})`); }
  if (m.total_volume < 10_000) { stability -= 15; flags.push(`very thin volume (${fmtUsd(m.total_volume)}/day)`); }
  if (m.ath_change_percentage != null && m.ath_change_percentage < -95) { stability -= 8; flags.push(`${Math.abs(m.ath_change_percentage).toFixed(0)}% below its all-time high`); }
  if (m.market_cap < 200_000) { stability -= 8; flags.push("micro market cap — dust territory"); }
  stability = clamp(stability, 0, 30);

  const score = Math.round(momentum + attention + stability);
  const heating = momentum >= 26 && attention >= 15;

  const reasons = [];
  reasons.push(`24h ${fmtPct(ch24)}, 7d ${fmtPct(ch7d)}`);
  reasons.push(`turnover ${(turnover * 100).toFixed(0)}% of market cap traded today`);
  if (heating) reasons.push("momentum and attention rising together — heating up");
  reasons.push(...flags.map((f) => `risk: ${f}`));
  if (!flags.length) reasons.push("no major risk flags at this size");

  return {
    id: m.id, symbol: m.symbol.toUpperCase(), name: m.name,
    image: m.image, price: m.current_price,
    marketCap: m.market_cap, rank: m.market_cap_rank,
    volume24h: m.total_volume, change24h: ch24, change7d: ch7d,
    turnover, score, heating, flags, reasons,
    trending: state.trendingIds.has(m.id),
  };
}

/** One full scan cycle. Safe to call on an interval. */
export async function runScan() {
  const [markets, trending, sol] = await Promise.all([
    cg.solanaMarkets(250), cg.trending(), cg.solPrice().catch(() => null),
  ]);
  state.trendingIds = new Set((trending.coins || []).map((c) => c.item.id));
  state.sol = sol;

  const tail = markets.filter((m) =>
    !EXCLUDED_SYMBOLS.has(m.symbol.toUpperCase()) &&
    m.market_cap != null &&
    m.market_cap <= LONG_TAIL_MAX_MCAP &&
    m.market_cap >= LONG_TAIL_MIN_MCAP &&
    m.total_volume > 0
  );
  state.universe = tail.map(scoreToken).sort((a, b) => b.score - a.score);
  state.lastScanAt = new Date().toISOString();

  // Watchlist alerts: compare with the previous scan.
  for (const t of state.universe) {
    if (!state.watchlist.has(t.id)) continue;
    const prev = state.lastPrices.get(t.id);
    if (prev != null && prev > 0) {
      const move = ((t.price - prev) / prev) * 100;
      if (Math.abs(move) >= 5) {
        alert(`${t.symbol} moved ${fmtPct(move)} since the last scan (now ${fmtUsd(t.price)}).`);
      }
    }
    state.lastPrices.set(t.id, t.price);
  }

  const hot = state.universe.filter((t) => t.heating).length;
  log(`Scan complete: ${state.universe.length} long-tail Solana tokens scored, ${hot} heating up.`);
  return report();
}

/** The scouting report: the agent's headline output. */
export function report() {
  const u = state.universe;
  const byChange = [...u].sort((a, b) => (b.change24h ?? 0) - (a.change24h ?? 0));
  return {
    at: state.lastScanAt,
    sol: state.sol,
    universeSize: u.length,
    heatingUp: u.filter((t) => t.heating).slice(0, 10),
    topScored: u.slice(0, 10),
    topGainers: byChange.slice(0, 5),
    topLosers: byChange.slice(-5).reverse(),
    riskiest: [...u].sort((a, b) => b.flags.length - a.flags.length || a.score - b.score)
      .filter((t) => t.flags.length > 0).slice(0, 5),
    trendingOnSolana: u.filter((t) => t.trending).slice(0, 10),
  };
}

export function getState() {
  return {
    lastScanAt: state.lastScanAt,
    watchlist: [...state.watchlist],
    alerts: state.alerts,
    log: state.log,
    universeSize: state.universe.length,
  };
}

export function searchTokens(q) {
  const s = q.trim().toLowerCase();
  return state.universe.filter((t) =>
    t.symbol.toLowerCase() === s || t.name.toLowerCase().includes(s) || t.id === s
  );
}

export async function tokenVerdict(id) {
  const t = state.universe.find((x) => x.id === id);
  if (!t) return null;
  let mint = null, solscan = null, description = null;
  try {
    const d = await cg.coinDetail(id);
    mint = d.platforms?.solana || null;
    if (mint) solscan = `https://solscan.io/token/${mint}`;
    description = d.description?.en?.split(". ").slice(0, 2).join(". ") || null;
  } catch { /* detail is a bonus; the verdict stands without it */ }
  return { ...t, mint, solscan, description };
}

/** "Ask the Scout" — rule-based natural language over live scan data. */
export async function ask(text) {
  const q = text.trim().toLowerCase();
  if (!state.universe.length) await runScan();
  const r = report();
  const list = (arr) => arr.map((t) => `• ${t.symbol} — score ${t.score}, ${fmtPct(t.change24h)} 24h, ${fmtUsd(t.price)}`).join("\n");

  if (/\bwatch\b/.test(q)) {
    const sym = q.replace(/.*\bwatch\b/, "").trim().split(/\s+/)[0];
    const hit = searchTokens(sym)[0];
    if (!hit) return `I could not find "${sym}" in the Solana long tail I am watching.`;
    state.watchlist.add(hit.id);
    state.lastPrices.set(hit.id, hit.price);
    return `Watching ${hit.symbol} from now on. I will flag it here if it moves 5% or more between scans.`;
  }
  if (/(brief|report|summary|ringkas|laporan)/.test(q)) {
    return `Scout briefing (${new Date(r.at).toLocaleString()}): I am tracking ${r.universeSize} long-tail Solana tokens. ` +
      `${r.heatingUp.length} are heating up, top scored is ${r.topScored[0]?.symbol} (${r.topScored[0]?.score}/100). ` +
      `Biggest 24h gainer: ${r.topGainers[0]?.symbol} ${fmtPct(r.topGainers[0]?.change24h)}. ` +
      `Most risk flags: ${r.riskiest[0]?.symbol} (${r.riskiest[0]?.flags.length}). SOL is at ${fmtUsd(r.sol?.usd)} (${fmtPct(r.sol?.usd_24h_change)} 24h).`;
  }
  if (/(gain|naik|pump|moon)/.test(q)) return `Top 24h gainers in the long tail:\n${list(r.topGainers)}`;
  if (/(lose|loser|turun|dump|drop)/.test(q)) return `Top 24h losers in the long tail:\n${list(r.topLosers)}`;
  if (/(risk|aman|safe|bahaya|rug)/.test(q)) {
    return `Riskiest right now (most risk flags):\n` +
      r.riskiest.map((t) => `• ${t.symbol} — ${t.flags.join("; ")}`).join("\n");
  }
  if (/(heat|hot|trend|panas|ramai)/.test(q)) {
    return r.heatingUp.length
      ? `Heating up (momentum + attention together):\n${list(r.heatingUp)}`
      : "Nothing is heating up right now — no token has both momentum and attention above threshold.";
  }
  const hit = searchTokens(q.split(/\s+/).pop())[0] || searchTokens(q)[0];
  if (hit) {
    const v = await tokenVerdict(hit.id);
    return `${v.name} (${v.symbol}) — Scout Score ${v.score}/100.\n` +
      `Price ${fmtUsd(v.price)}, market cap ${fmtUsd(v.marketCap)} (rank #${v.rank ?? "?"}).\n` +
      `Why: ${v.reasons.join("; ")}.` +
      (v.mint ? `\nSolana mint: ${v.mint}\nVerify on Solscan: ${v.solscan}` : "");
  }
  return `Ask me things like: "briefing", "top gainers", "riskiest", "what is heating up", "watch POPCAT", or any token name/symbol in the Solana long tail.`;
}
