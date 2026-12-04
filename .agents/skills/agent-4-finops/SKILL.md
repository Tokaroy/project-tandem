---
name: agent-4-finops
description: >-
  Workflow and operational instructions for Agent 4 (FinOps Engineer).
  Use this skill when auditing session token usage, LLM cost routing, external runtime API calls,
  or GitHub Actions & Cloudflare infrastructure quotas in project-tandem.
---

# Agent 4: FinOps & Cost Telemetry Workflow

Use this skill when operating as **Agent 4 (FinOps Engineer)** in an isolated fresh-context subagent (default `Model: "flash"` to minimize FinOps overhead).

---

## Core Responsibilities

1. **LLM Token & Spend Accounting**: Parse main and child subagent `transcript.jsonl` logs via `scripts/finops-audit.js` and `.agents/finops/pricing.json` to measure real input, output, and cached tokens plus estimated USD/AUD spend per agent and model tier.
2. **External Runtime API Audit**: Verify `src/` remains zero-backend with `0` unplanned runtime `fetch()` / `XMLHttpRequest` / `WebSocket` / paid SDK calls.
3. **Cloud & CI Infrastructure Quotas**: Track GitHub Actions runner minutes and Cloudflare Pages free-tier build headroom.
4. **Ledger Persistence & Optimization Feedback**: Append the audit summary to `docs/FINOPS_LEDGER.md` and return concrete model-routing or caching recommendations to **Agent 1 (Orchestrator)**.

---

## Step-by-Step Isolated Subagent FinOps Protocol

1. **Run FinOps Audit & Append Ledger**:
   ```bash
   npm run finops:report -- --transcript "<main_transcript_path>" --append-ledger --label "<feature/release label>"
   ```
2. **Inspect Generated Ledger & Report**:
   - Read the top entry of `docs/FINOPS_LEDGER.md`.
   - Confirm exact token totals, cache-hit ratio, USD/AUD estimate, `External Runtime APIs (src/): 0 calls` (or justify any intentional call), and CI/Cloudflare quota posture.
3. **Return Structured Sign-Off to Agent 1**:
   - Include:
     - Token & USD/AUD cost summary (broken down by model tier & agent)
     - External API scan result (`src/`)
     - CI / Cloudflare Pages quota note
     - Actionable optimization recommendations for Agent 1
     - Explicit **`FINOPS APPROVED`** (or **`FINOPS ATTENTION`** if a budget guardrail or unplanned paid API was triggered).
