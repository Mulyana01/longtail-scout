// Smoke test: boots the agent core against the LIVE CoinGecko API and
// asserts the scan, scoring, and ask layers all produce sane output.
// Run: npm test   (needs network access to api.coingecko.com)

import assert from "node:assert";
import * as agent from "../lib/agent.js";

const report = await agent.runScan();
assert.ok(report.universeSize >= 20, `expected a real universe, got ${report.universeSize}`);
assert.ok(report.topScored.length >= 5, "expected at least 5 scored tokens");
for (const t of report.topScored) {
  assert.ok(t.score >= 0 && t.score <= 100, `score out of range for ${t.symbol}: ${t.score}`);
  assert.ok(t.reasons.length >= 2, `missing reasoning for ${t.symbol}`);
}
console.log(`scan OK — ${report.universeSize} tokens, top: ${report.topScored[0].symbol} (${report.topScored[0].score})`);

const verdict = await agent.tokenVerdict(report.topScored[0].id);
assert.ok(verdict, "verdict missing");
console.log(`verdict OK — ${verdict.symbol}, mint: ${verdict.mint || "(none on CoinGecko)"}`);

const answer = await agent.ask("briefing");
assert.match(answer, /Scout briefing/);
console.log("ask OK —", answer.slice(0, 110) + "…");

console.log("SMOKE TEST PASSED");
