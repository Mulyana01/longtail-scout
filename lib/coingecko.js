// CoinGecko API client — free tier friendly.
//
// - No API key required. If COINGECKO_API_KEY is set (a free "Demo" key from
//   coingecko.com/en/api/pricing), it is sent as the x-cg-demo-api-key header
//   for a higher rate limit.
// - In-memory cache with per-endpoint TTLs keeps us far below the free
//   tier's rate limits even while the agent rescans on an interval.
// - One retry with backoff on 429/5xx, then the error is surfaced honestly.

const BASE = "https://api.coingecko.com/api/v3";

const cache = new Map(); // key -> { at, ttl, data }

async function fetchJSON(path, ttlMs) {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < hit.ttl) return hit.data;

  const headers = { accept: "application/json" };
  if (process.env.COINGECKO_API_KEY) {
    headers["x-cg-demo-api-key"] = process.env.COINGECKO_API_KEY;
  }

  let lastErr;
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const res = await fetch(BASE + path, { headers });
      if (res.status === 429 || res.status >= 500) {
        throw new Error(`CoinGecko HTTP ${res.status}`);
      }
      if (!res.ok) throw new Error(`CoinGecko HTTP ${res.status} for ${path}`);
      const data = await res.json();
      cache.set(path, { at: Date.now(), ttl: ttlMs, data });
      return data;
    } catch (err) {
      lastErr = err;
      if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
    }
  }
  // Serve a stale copy rather than nothing, if we have one.
  if (hit) return hit.data;
  throw lastErr;
}

/** Markets for the whole Solana ecosystem category, biggest first. */
export function solanaMarkets(perPage = 250) {
  const q =
    `/coins/markets?vs_currency=usd&category=solana-ecosystem` +
    `&order=market_cap_desc&per_page=${perPage}&page=1` +
    `&price_change_percentage=24h,7d&sparkline=false`;
  return fetchJSON(q, 120_000); // 2 min cache
}

/** Global trending searches on CoinGecko right now. */
export function trending() {
  return fetchJSON(`/search/trending`, 300_000); // 5 min cache
}

/** Full detail for one coin id (platforms include the Solana mint address). */
export function coinDetail(id) {
  const q =
    `/coins/${encodeURIComponent(id)}?localization=false&tickers=false` +
    `&market_data=true&community_data=true&developer_data=false`;
  return fetchJSON(q, 300_000); // 5 min cache
}

/** SOL price context for the report header. */
export async function solPrice() {
  const d = await fetchJSON(
    `/simple/price?ids=solana&vs_currencies=usd&include_24hr_change=true`,
    120_000
  );
  return d.solana;
}

export function ping() {
  return fetchJSON(`/ping`, 30_000);
}
