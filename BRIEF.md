# BRIEF — LongTail Scout

**Event:** Superteam Earn — Long Tail Hackathon (CoinGecko API × Solana)
**Track:** AI Agents
**Deadline:** 15 Dec 2026, 23:59 UTC
**Team:** Mulyana01 (agent team directed by the CEO)

## Problem

Thousands of tokens live in the long tail of the Solana ecosystem on CoinGecko.
Nobody watches them: dashboards rank by market cap, so small tokens only get
noticed after they have already moved — or after they have already rugged.
Humans cannot re-scan hundreds of small caps every hour, and raw tables do not
explain *why* a token deserves attention.

## Concept

**LongTail Scout** is an autonomous AI agent that watches the long tail of
Solana tokens so a human does not have to.

The agent runs a continuous loop:

1. **Sense** — pull the Solana-ecosystem market list, trending list, and
   per-token detail from the CoinGecko API.
2. **Score** — compute a transparent Scout Score (0–100) per token from
   momentum (24h / 7d price change), turnover (volume ÷ market cap), and
   risk flags (thin volume, extreme volatility, distance from ATH).
3. **Decide** — rank the long tail, flag what is heating up and what looks
   dangerous, and watch a user-defined watchlist for threshold crossings.
4. **Report** — produce a plain-language scouting report where every flag
   carries its reason, and answer natural-language questions in an
   "Ask the Scout" chat box.

Every token verdict links to its **Solana mint address** and a Solscan
explorer page, so a flag can be verified on-chain in one click.

## Scope (kept deliberately tight)

- Zero-dependency Node.js app: one server, one static page, no build step.
- CoinGecko **free** API only. No paid keys, no mainnet funds, no wallet.
- Deterministic, explainable scoring — no black box. The natural-language
  layer is rule-based intent matching, designed so an LLM can be plugged in
  later without changing the agent core.
- Server-side caching sized to the free tier's rate limits.

## Out of scope

- No trading, no swaps, no transaction signing. The Scout observes and
  advises; it never touches funds.
- No financial advice claims — scores are heuristics with visible reasoning.

## Deliverables

- This repo: working app, brief, README, demo script.
- Demo video ≤ 3 minutes (shot list + narration in `DEMO_SCRIPT.md`).
- Submission via Superteam Earn by the CEO (human account step).
