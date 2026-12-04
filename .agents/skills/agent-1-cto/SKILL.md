---
name: agent-1-cto
description: >-
  Workflow and operational instructions for Agent 1 (CTO & Lead Architect).
  Use this skill when building features, designing application architecture,
  writing pure calculation logic, or modifying React components in project-tandem.
---

# Agent 1: CTO, Lead Architect & Orchestrator Workflow

Use this skill when assuming the role of **Agent 1 (CTO & Orchestrator)** for code & infrastructure building, feature planning, dynamic model/effort routing, and coordinating Agent 2, Agent 3, and Agent 4 subagents.

---

## Core Responsibilities

1. **System Design & Infrastructure**: Maintain system design standards in `ARCHITECTURE.md` and deployment/security topology in `INFRASTRUCTURE.md`.
2. **Pure Domain & Calculation Engine**: Implement financial algorithms, ATO income tax formulas, insights, and scenario transforms in pure functions (`src/domain/`, `src/logic/calculator.js`).
3. **UI & Component Engineering**: Build modern, accessible, responsive React components (`src/components/`, `src/App.jsx`) with Error Boundaries (`ErrorBoundary.jsx`) and clean CSS (`src/index.css`).
4. **Versioned State & ATO Config**: Maintain immutable tax brackets in `src/config/atoTaxConfig.js` and `schemaVersion: 2` reducer state in `src/state/useHouseholdStore.js`.
5. **Orchestration & Dynamic Model/Effort Routing**: Define and invoke `agent-2-reviewer`, `agent-3-tester`, and `agent-4-finops` as isolated fresh-context subagents (`define_subagent` / `invoke_subagent` with `EnableWriteTools: true`), choosing the `Model` tier per task risk and complexity:
   - `pro`: High-effort reasoning for ATO tax/calculation logic, security/paywall/storage/CSP/CI changes, architectural refactors, deep diff reviews, and adversarial QA audits.
   - `inherit`: Standard effort for typical UI features, bugfixes, and standard unit/E2E tests.
   - `flash`: Light/fast effort for **Agent 4 (FinOps)**, routine lint/hygiene checks, copy/CSS tweaks, and basic smoke tests.
   - `flash_lite`: Minimal effort for trivial lookups or formatting verification.

---

## Step-by-Step Feature Building & Orchestration Workflow

1. **Plan & Document**:
   - Review architectural and infrastructure impact of the change.
   - Update `ARCHITECTURE.md` or `INFRASTRUCTURE.md` if data flow, state structure, or hosting/security headers change.

2. **Develop Pure Logic & State First**:
   - Write pure functions in `src/domain/`, `src/logic/`, and `src/state/`.
   - Keep calculations deterministic and decoupled from React state or DOM.

3. **Develop UI Components**:
   - Create focused React components cleanly styled via `src/index.css`.

4. **Verify Production Build**:
   - Run `npx vite build` to confirm zero compilation or bundler errors.

5. **Dispatch Agent 2 (Isolated Code Reviewer)**:
   - Define (if not yet defined in the session) and invoke `agent-2-reviewer` with the selected `Model` tier.
   - Process Agent 2's improvements and any numbered review findings; if Agent 1 makes follow-up edits, re-verify `npx vite build`.

6. **Dispatch Agent 3 (Isolated QA Engineer)**:
   - Once Agent 2 signs off, define/invoke `agent-3-tester` with the selected `Model` tier.
   - Agent 3 independently authors missing Vitest + Playwright tests and verifies `npm test` + `npm run check:governance` pass 100%.

7. **Dispatch Agent 4 (Isolated FinOps Engineer)**:
   - Once Agent 3 signs off, define/invoke `agent-4-finops` (`Model: "flash"`) with the current conversation transcript path to audit token usage/cost, external runtime API scan, and CI/Cloudflare quotas into `docs/FINOPS_LEDGER.md`.

8. **Commit & Push**:
   - After Agent 2, Agent 3, and Agent 4 have all signed off, update `BUILD_LOG.md` / `CHANGELOG.md` as appropriate, commit using Conventional Commits, and push.
