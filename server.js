// LongTail Scout — zero-dependency Node server.
//
// Serves the UI, exposes the agent over JSON, and runs the agent's
// autonomous scan loop on an interval (SCAN_INTERVAL_MIN, default 15).
//
//   node server.js            # http://localhost:8787
//   COINGECKO_API_KEY=...     # optional free Demo key, higher rate limit

import http from "node:http";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import * as agent from "./lib/agent.js";
import * as cg from "./lib/coingecko.js";

const PORT = process.env.PORT || 8787;
const INTERVAL_MIN = Number(process.env.SCAN_INTERVAL_MIN || 15);
const here = path.dirname(fileURLToPath(import.meta.url));

let scanning = false;
async function scanGuarded() {
  if (scanning) return;
  scanning = true;
  try { await agent.runScan(); }
  catch (err) { console.error("scan failed:", err.message); }
  finally { scanning = false; }
}

function json(res, code, body) {
  res.writeHead(code, { "content-type": "application/json" });
  res.end(JSON.stringify(body));
}

function readBody(req) {
  return new Promise((resolve) => {
    let data = "";
    req.on("data", (c) => (data += c));
    req.on("end", () => { try { resolve(JSON.parse(data || "{}")); } catch { resolve({}); } });
  });
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  try {
    if (url.pathname === "/api/health") {
      const pong = await cg.ping();
      return json(res, 200, { ok: true, coingecko: pong, ...agent.getState() });
    }
    if (url.pathname === "/api/report") {
      if (!agent.getState().lastScanAt) await scanGuarded();
      return json(res, 200, agent.report());
    }
    if (url.pathname === "/api/state") return json(res, 200, agent.getState());
    if (url.pathname === "/api/scan" && req.method === "POST") {
      await scanGuarded();
      return json(res, 200, agent.report());
    }
    if (url.pathname.startsWith("/api/token/")) {
      const id = decodeURIComponent(url.pathname.slice("/api/token/".length));
      const v = await agent.tokenVerdict(id);
      return v ? json(res, 200, v) : json(res, 404, { error: "token not in the scouted universe" });
    }
    if (url.pathname === "/api/ask" && req.method === "POST") {
      const { q } = await readBody(req);
      if (!q) return json(res, 400, { error: "missing q" });
      return json(res, 200, { answer: await agent.ask(q) });
    }
    if (url.pathname === "/" || url.pathname === "/index.html") {
      const html = await readFile(path.join(here, "public", "index.html"), "utf8");
      res.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      return res.end(html);
    }
    return json(res, 404, { error: "not found" });
  } catch (err) {
    return json(res, 500, { error: err.message });
  }
});

server.listen(PORT, async () => {
  console.log(`LongTail Scout on http://localhost:${PORT} — first scan running…`);
  await scanGuarded();
  console.log("First scan complete. Autonomous rescans every", INTERVAL_MIN, "min.");
  setInterval(scanGuarded, INTERVAL_MIN * 60_000).unref();
});
