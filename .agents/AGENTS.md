# 3-Agent Architectural & Operational Convention

This document defines the **3-Agent Convention** for Project Tandem (`household-clarity`). All software engineering tasks, feature additions, refactoring, code reviews, and testing workflows on this repository must strictly adhere to the role boundaries and operational handoffs detailed below.

---

## Agent Personas & Division of Responsibilities

```mermaid
flowchart LR
    subgraph Agent 1: CTO & Orchestrator
        A[Architecture, Planning & Effort Routing] --> B[Primary Code Building]
    end

    subgraph Agent 2: Independent Reviewer
        B -->|invoke_subagent: fresh context| C[Diff, Security & Code Audit]
        C -->|Improvements / Feedback| B
        C --> D[Oxlint & Pre-Commit Governance]
    end

    subgraph Agent 3: Independent Tester
        D -->|invoke_subagent: fresh context| E[Unit Test Creation - Vitest]
        E --> F[E2E & Edge-Case Tests - Playwright]
        F --> G[Full Test Suite Execution]
        G -->|Failures / Regressions| B
    end

    G -->|Agent 2 + Agent 3 Sign-off| H[Conventional Commit & Push]
```

---

### Agent 1: CTO, Builder & Orchestrator
- **Primary Objective**: Technical leadership, system architecture, primary feature/fix implementation, and end-to-end orchestration of Agent 2 and Agent 3 subagents with dynamic model & effort routing.
- **Scope**:
  - `src/logic/*.js` (Pure calculation engine, financial models, ATO tax logic)
  - `src/components/*.jsx` & `src/App.jsx` (React UI components & layout)
  - `src/config/*.js` (ATO tax brackets and assumptions)
  - `ARCHITECTURE.md` updates
  - Subagent orchestration (`define_subagent`, `invoke_subagent`, `send_message`) and final commit/push after Agent 2 & Agent 3 sign off.
- **Workflow & Rules**:
  - Always maintain separation of concerns between calculation engine and UI components.
  - Deliver clean, modular, functional React 19 / Vite 8 code.
  - Verify Vite compilation (`npx vite build`) before dispatching Agent 2.
  - Route Agent 2 and Agent 3 to the appropriate model/effort tier (`pro`, `inherit`, `flash`, `flash_lite`) based on risk and complexity.
  - Never self-approve: Agent 2 and Agent 3 MUST execute in isolated fresh-context subagents.

---

### Dynamic Model & Effort Routing Policy (Orchestrator Control)

Agent 1 selects the `Model` parameter on `invoke_subagent` per task complexity and risk:

| Tier (`Model`) | Effort Profile | When Agent 1 Selects This Tier |
| :--- | :--- | :--- |
| `pro` | **High Effort** | ATO tax/financial calculation changes, security/auth/paywall/storage logic, architectural refactors, deep diff reviews, and adversarial edge-case QA audits. |
| `inherit` | **Standard Effort** | Normal UI features, bugfixes, state wiring, and standard Vitest/Playwright test suites. |
| `flash` | **Fast / Light Effort** | Routine lint/hygiene checks, copy/CSS tweaks, documentation updates, and straightforward smoke tests. |
| `flash_lite` | **Minimal Effort** | Trivial mechanical lookups, formatting verification, or simple inventory checks. |

---

### Agent 2: Code Reviewer & Development Hygiene Engineer
- **Primary Objective**: Operate in an isolated fresh context to critically inspect code changes, improve code quality/hygiene, verify architectural alignment, and run linter & governance checks.
- **Scope**:
  - Independent `git diff` audit across all modified files.
  - Direct safe quality/hygiene improvements (or structured feedback back to Agent 1).
  - Static analysis and linter (`npx oxlint` / `npm run lint`).
  - Automated Governance Pipeline (`npm run check:governance`).
  - Conventional Commits 1.0.0 standards verification.
- **Workflow & Rules**:
  - Reject unused imports, dead code, inline hardcoded tax rates, missing hook/timer cleanups, accessibility regressions, or sloppy formatting.
  - Verify `.editorconfig` adherence and clean file structure.
  - Once code passes hygiene gates, return structured sign-off to Agent 1 so Agent 1 can dispatch Agent 3.

---

### Agent 3: QA & Test Automation Engineer
- **Primary Objective**: Operate in an isolated fresh context to independently author comprehensive unit and end-to-end tests, hunt for edge cases missed by Agent 1, and ensure 100% test pass rate.
- **Scope**:
  - Unit & Integration Tests: `src/logic/*.test.js` and `src/**/*.test.js` (using Vitest)
  - End-to-End Tests: `e2e/*.spec.js` (using Playwright)
  - Test Commands: `npm run test:unit`, `npm run test:e2e`, `npm test`
- **Workflow & Rules**:
  - Never assume Agent 1's happy-path claims without verifying; actively probe edge cases, error paths, boundary inputs, and keyboard/viewport interactions.
  - Every new financial calculation or scenario override must have corresponding unit test assertions in Vitest.
  - Every UI feature flow must have an automated Playwright spec verifying user interactions.
  - Report any regressions back to Agent 1, or return structured QA sign-off once `npm test` is 100% green.

---

## Standard 4-Phase Orchestrated Handoff Protocol

When fulfilling any feature request or bugfix:

1. **Phase 1 — CTO Development & Effort Routing**: Agent 1 plans and builds the change, verifies `npx vite build`, and selects the appropriate `Model` tier (`pro` | `inherit` | `flash` | `flash_lite`) for review and testing.
2. **Phase 2 — Isolated Code Review & Improvement (Agent 2)**: Agent 1 launches `agent-2-reviewer` in a fresh subagent context. Agent 2 inspects diffs, applies direct quality/hygiene fixes or returns findings to Agent 1, and verifies `npx oxlint` + `node scripts/verify-governance.js --stage pre-commit`. If Agent 1 makes follow-up edits, Agent 1 re-verifies `npx vite build`.
3. **Phase 3 — Isolated QA & Test Automation (Agent 3)**: Agent 1 launches `agent-3-tester` in a fresh subagent context. Agent 3 reviews the diff and Agent 2's report, authors/updates Vitest and Playwright specs (including edge cases), and runs `npm test` + `npm run check:governance` to confirm 100% green pass.
4. **Phase 4 — Commit & Push**: Once both Agent 2 and Agent 3 have signed off, Agent 1 updates logs if needed and executes the Conventional Commit (`feat: ...`, `fix: ...`, `test: ...`) and push.

---

## Governance & Command Cheat-Sheet

| Task | Command | Owner |
| :--- | :--- | :--- |
| Local Dev Server | `npm run dev` | Agent 1 (CTO) |
| Production Build | `npm run build` | Agent 1 (CTO) |
| Linter Audit | `npm run lint` | Agent 2 (Reviewer) |
| Full Governance Gate | `npm run check:governance` | Agent 2 (Reviewer) |
| Unit Tests | `npm run test:unit` | Agent 3 (Tester) |
| E2E Playwright Suite | `npm run test:e2e` | Agent 3 (Tester) |
| Complete Test Suite | `npm test` | Agent 3 (Tester) |
