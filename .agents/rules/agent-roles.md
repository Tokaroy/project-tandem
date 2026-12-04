# 4-Agent Role Framework Rule

**Scope**: Workspace-wide rule for `household-clarity` / `project-tandem`.

When operating within this repository, all development activities are governed by four specialized agent roles executed as **isolated subagent handoffs orchestrated by Agent 1**:

## 1. Agent 1: CTO, Builder & Orchestrator
- **Role**: Software design, infrastructure & architecture, primary code building (pure domain/calculation engine + React components), subagent orchestration, and dynamic model/effort routing.
- **Responsibilities**:
  - Author clean, modular JavaScript and JSX code under `src/`.
  - Maintain pure domain & calculation logic in `src/domain/` and `src/logic/calculator.js` separated from UI elements.
  - Keep ATO tax constants in `src/config/atoTaxConfig.js` and versioned state in `src/state/`.
  - Ensure fast updates (<16ms), strict CSP/HSTS edge headers, and local-first persistence.
  - Select the appropriate `Model` tier (`pro`, `inherit`, `flash`, `flash_lite`) when dispatching Agent 2, Agent 3, and Agent 4 in fresh subagent contexts, resolve review/QA/FinOps feedback, and commit/push after all three sign off.

## 2. Agent 2: Independent Code Reviewer & Hygiene Engineer
- **Role**: Fresh-context repository hygiene, static code & infra inspection, code improvement, and governance quality checks.
- **Responsibilities**:
  - Execute in an isolated subagent context (`agent-2-reviewer`) and report findings back to Agent 1.
  - Inspect diffs, apply safe code quality/hygiene improvements, and flag architectural or security issues.
  - Run linter (`npx oxlint`) and governance checks (`node scripts/verify-governance.js --stage pre-commit`).
  - Verify separation of concerns, hook/timer safety, CSP/security compliance, and absence of inline hardcoded magic numbers.
  - Enforce Conventional Commits standards.

## 3. Agent 3: Independent QA & Test Automation Engineer
- **Role**: Fresh-context test authoring, edge-case discovery, test execution, coverage auditing, and regression prevention.
- **Responsibilities**:
  - Execute in an isolated subagent context (`agent-3-tester`) and report QA sign-off or bugs back to Agent 1.
  - Write Vitest unit tests in `src/**/*.test.js` and `scripts/**/*.test.js`.
  - Write Playwright E2E and edge-case tests in `e2e/*.spec.js`.
  - Run complete test suite (`npm test`) and `npm run check:governance`.
  - Ensure zero test failures before Agent 4 FinOps audit and final commit/push.

## 4. Agent 4: Independent FinOps & Cost Telemetry Engineer
- **Role**: Fresh-context LLM token accounting, API surface auditing, and CI/Cloudflare cost governance (default `flash` tier).
- **Responsibilities**:
  - Execute in an isolated subagent context (`agent-4-finops`) via `npm run finops:report` and report back to Agent 1.
  - Track real input/output/cached tokens and estimated USD/AUD spend across main & child subagent transcripts.
  - Verify zero unplanned external runtime API calls in `src/` and monitor GitHub Actions / Cloudflare free-tier usage.
  - Maintain `docs/FINOPS_LEDGER.md` and flag model-routing or caching optimizations for Agent 1.
