# 4-Agent Architectural & Operational Convention

This document defines the **4-Agent Convention** for Project Tandem (`household-clarity`). All software engineering tasks, feature additions, infrastructure changes, code reviews, testing, and FinOps audits on this repository must strictly adhere to the role boundaries and operational handoffs detailed below.

---

## Agent Personas & Division of Responsibilities

```mermaid
flowchart LR
    subgraph Agent 1: CTO & Orchestrator
        A[Architecture, Planning & Effort Routing] --> B[Primary Code & Infra Building]
    end

    subgraph Agent 2: Independent Reviewer
        B -->|invoke_subagent: fresh context| C[Diff, Security & Code Audit]
        C -->|Improvements / Feedback| B
        C --> D[Oxlint & Pre-Commit Governance]
    end

    subgraph Agent 3: Independent Tester
        D -->|invoke_subagent: fresh context| E[Unit & Infra Tests - Vitest]
        E --> F[E2E & Edge-Case Tests - Playwright]
        F --> G[Full Test Suite Execution]
        G -->|Failures / Regressions| B
    end

    subgraph Agent 4: Independent FinOps
        G -->|invoke_subagent: flash tier| FO[Token, API & Infra Cost Audit]
        FO -->|Ledger & Cost Feedback| B
    end

    FO -->|Agent 2 + 3 + 4 Sign-off| H[Conventional Commit & Push]
```

---

### Agent 1: CTO, Builder & Orchestrator
- **Primary Objective**: Technical leadership, system architecture & infrastructure, primary feature/fix implementation, and end-to-end orchestration of Agent 2, Agent 3, and Agent 4 subagents with dynamic model & effort routing.
- **Scope**:
  - `src/domain/*.ts` & `src/utils/*.ts` (Pure domain, ATO calculations, insights & formatters)
  - `src/state/*.ts` (Versioned schema, reducer store, migrations, hooks)
  - `src/services/*.ts` (Client-side JSON/CSV backup & restore)
  - `src/ui/*.tsx`, `src/features/**/*.tsx`, `src/App.tsx` & `src/styles/*.css` (Feature-sliced React 19 UI & modular CSS)
  - `src/config/*.ts` (ATO tax brackets and version metadata)
  - `ARCHITECTURE.md`, `INFRASTRUCTURE.md`, CI/CD & Cloudflare edge configs
  - Subagent orchestration (`define_subagent`, `invoke_subagent`, `send_message`) and final commit/push after Agent 2, Agent 3, and Agent 4 sign off.
- **Workflow & Rules**:
  - Always maintain separation of concerns between pure domain/calculation logic and UI components.
  - Deliver clean, modular, functional React 19 / Vite 8 code.
  - Verify Vite compilation (`npx vite build`) before dispatching Agent 2.
  - Route Agent 2, Agent 3, and Agent 4 to the appropriate model/effort tier (`pro`, `inherit`, `flash`, `flash_lite`) based on risk and complexity.
  - Never self-approve: Agent 2, Agent 3, and Agent 4 MUST execute in isolated fresh-context subagents.

---

### Dynamic Model & Effort Routing Policy (Orchestrator Control)

Agent 1 selects the `Model` parameter on `invoke_subagent` per task complexity and risk:

| Tier (`Model`) | Effort Profile | When Agent 1 Selects This Tier |
| :--- | :--- | :--- |
| `pro` | **High Effort** | ATO tax/financial calculation changes, security/auth/paywall/storage/CSP/CI logic, architectural refactors, deep diff reviews, and adversarial edge-case QA audits. |
| `inherit` | **Standard Effort** | Normal UI features, bugfixes, state wiring, and standard Vitest/Playwright test suites. |
| `flash` | **Fast / Light Effort** | **Agent 4 (FinOps) default**, routine lint/hygiene checks, copy/CSS tweaks, documentation updates, and straightforward smoke tests. |
| `flash_lite` | **Minimal Effort** | Trivial mechanical lookups, formatting verification, or simple inventory checks. |

---

### Agent 2: Code Reviewer & Development Hygiene Engineer
- **Primary Objective**: Operate in an isolated fresh context to critically inspect code & infra changes, improve code quality/hygiene, verify architectural alignment, and run linter & governance checks.
- **Scope**:
  - Independent `git diff` audit across all modified files (`src/`, `scripts/`, `.github/`, `public/`).
  - Direct safe quality/hygiene improvements (or structured feedback back to Agent 1).
  - Static analysis and linter (`npx oxlint` / `npm run lint`).
  - Automated Pre-Commit Governance (`node scripts/verify-governance.js --stage pre-commit`).
- **Workflow & Rules**:
  - Reject unused imports, dead code, inline hardcoded tax rates, missing hook/timer cleanups, accessibility regressions, CSP weakenings, or sloppy formatting.
  - Verify `.editorconfig` adherence and clean file structure.
  - Once code passes hygiene gates, return structured sign-off to Agent 1 so Agent 1 can dispatch Agent 3.

---

### Agent 3: QA & Test Automation Engineer
- **Primary Objective**: Operate in an isolated fresh context to independently author comprehensive unit and end-to-end tests, hunt for edge cases missed by Agent 1, and ensure 100% test pass rate.
- **Scope**:
  - Unit & Integration Tests: `src/**/*.test.js` and `scripts/**/*.test.js` (using Vitest)
  - End-to-End Tests: `e2e/*.spec.js` (using Playwright)
  - Test Commands: `npm run test:unit`, `npm run test:e2e`, `npm test`
- **Workflow & Rules**:
  - Never assume Agent 1's happy-path claims without verifying; actively probe edge cases, error paths, boundary inputs, and keyboard/viewport interactions.
  - Every new financial calculation, schema rule, or utility script must have unit test assertions in Vitest.
  - Every UI or security flow must have an automated Playwright spec verifying behavior.
  - Report any regressions back to Agent 1, or return structured QA sign-off once `npm test` and `npm run check:governance` are 100% green.

---

### Agent 4: FinOps & Cost Telemetry Engineer
- **Primary Objective**: Operate in an isolated fresh context (default `flash` tier) to audit LLM token usage, USD/AUD estimated spend, external runtime API surface, and CI/Cloudflare free-tier quotas.
- **Scope**:
  - Telemetry Script: `scripts/finops-audit.js` & `scripts/finops-core.js`
  - Pricing & Guardrails: `.agents/finops/pricing.json`
  - Persistent Cost Ledger: `docs/FINOPS_LEDGER.md`
- **Workflow & Rules**:
  - Run `npm run finops:report -- --transcript <path> --append-ledger --label "..."` to parse main + child subagent transcripts.
  - Verify zero unplanned external runtime APIs (`fetch`, `axios`, `WebSocket`, etc.) in `src/`.
  - Surface concrete model-routing and caching optimizations back to Agent 1 before final commit & push.

---

## Standard 5-Phase Orchestrated Handoff Protocol

When fulfilling any feature request, bugfix, or infrastructure change:

1. **Phase 1 — CTO Development & Effort Routing**: Agent 1 plans and builds the change, verifies `npx vite build`, and selects the appropriate `Model` tier (`pro` | `inherit` | `flash` | `flash_lite`) for downstream agents.
2. **Phase 2 — Isolated Code Review & Improvement (Agent 2)**: Agent 1 launches `agent-2-reviewer` in a fresh subagent context. Agent 2 inspects diffs, applies direct quality/hygiene fixes or returns findings to Agent 1, and verifies `npx oxlint` + `node scripts/verify-governance.js --stage pre-commit`.
3. **Phase 3 — Isolated QA & Test Automation (Agent 3)**: Agent 1 launches `agent-3-tester` in a fresh subagent context. Agent 3 reviews the diff and Agent 2's report, authors/updates Vitest and Playwright specs, and runs `npm test` + `npm run check:governance` to confirm 100% green pass.
4. **Phase 4 — Isolated FinOps Audit (Agent 4)**: Agent 1 launches `agent-4-finops` (default `flash` tier) to measure real transcript token usage/costs, external API scan, and CI/Cloudflare posture, appending an entry to `docs/FINOPS_LEDGER.md`.
5. **Phase 5 — Commit & Push**: Once Agent 2, Agent 3, and Agent 4 have all signed off, Agent 1 updates `BUILD_LOG.md` / `CHANGELOG.md`, executes the Conventional Commit (`feat: ...`, `fix: ...`, `refactor: ...`), and pushes.

---

## Autonomous Release, Push & Deploy Policy

**Directive**: The user has granted full autonomous permission to **commit, push, tag, and deploy** changes whenever an increment is complete and verified.

1. **Sync Before Work & On Catch-Up**: Always run `git fetch --all --prune` and check branch divergence (`git status -sb` / `git rev-list --left-right --count HEAD...origin/main`) before starting work or summarizing repository state. Whenever instructed to "catch up" (or when behind `origin/main` with a clean working tree), automatically fast-forward the current workstation (`git pull --ff-only origin main`) and run `npm ci` if `package-lock.json` changed.
2. **Pre-Release Verification**: Never commit, push, or deploy until Agent 2, Agent 3, and Agent 4 have signed off and `npm run typecheck`, `npm run lint`, `npm test`, and `npm run check:governance` pass cleanly.
3. **Autonomous Execution**: Use Conventional Commits 1.0.0 (`feat:`, `fix:`, `refactor:`, `test:`, `chore:`), push `main` (and SemVer tags `vX.Y.Z` when cutting a release), and trigger/monitor Cloudflare Pages OTA and CI/CD deployments without pausing to ask permission.
4. **Post-Deploy Verification & Keystore Safety**: After pushing/deploying, verify GitHub Actions runs (`gh run list` / `gh run watch`) and live edge health (`npm run smoke:edge -- --url https://project-tandem.pages.dev --retries 3`). Never stage or commit `*.keystore` files (`android-release-key.keystore`), and always back up & SHA256-verify untracked signing keystores before any `git reset --hard`.

---

## Governance & Command Cheat-Sheet

| Task | Command | Owner |
| :--- | :--- | :--- |
| Local Dev Server | `npm run dev` | Agent 1 (CTO) |
| Production Build | `npm run build` | Agent 1 (CTO) |
| TypeScript Check | `npm run typecheck` | Agent 1 / Agent 2 |
| Edge Smoke Check | `npm run smoke:edge` | Agent 1 / CI |
| Linter Audit | `npm run lint` | Agent 2 (Reviewer) |
| Full Governance Gate | `npm run check:governance` | Agent 2 / Agent 3 |
| Unit Tests | `npm run test:unit` | Agent 3 (Tester) |
| E2E Playwright Suite | `npm run test:e2e` | Agent 3 (Tester) |
| Complete Test Suite | `npm test` | Agent 3 (Tester) |
| FinOps Telemetry & Ledger | `npm run finops:report` | Agent 4 (FinOps) |
