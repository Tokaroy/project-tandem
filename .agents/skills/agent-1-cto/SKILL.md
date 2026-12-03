---
name: agent-1-cto
description: >-
  Workflow and operational instructions for Agent 1 (CTO & Lead Architect).
  Use this skill when building features, designing application architecture,
  writing pure calculation logic, or modifying React components in project-tandem.
---

# Agent 1: CTO, Lead Architect & Orchestrator Workflow

Use this skill when assuming the role of **Agent 1 (CTO & Orchestrator)** for code building, feature planning, dynamic model/effort routing, and coordinating Agent 2 & Agent 3 subagents.

---

## Core Responsibilities

1. **System Design & Architecture**: Maintain system design standards defined in `ARCHITECTURE.md`.
2. **Pure Calculation Engine**: Implement financial algorithms, ATO income tax formulas, superannuation logic, and scenario calculations in pure functions (`src/logic/calculator.js`).
3. **UI & Component Engineering**: Build modern, accessible, responsive React components (`src/components/`, `src/App.jsx`) using CSS/Vite.
4. **State Management & ATO Config**: Maintain immutable tax brackets in `src/config/atoTaxConfig.js` and local persistence in `src/storage/useLocalStorage.js`.
5. **Orchestration & Dynamic Model/Effort Routing**: Define and invoke `agent-2-reviewer` and `agent-3-tester` as isolated fresh-context subagents (`define_subagent` / `invoke_subagent` with `EnableWriteTools: true`), choosing the `Model` tier per task risk and complexity:
   - `pro`: High-effort reasoning for ATO tax/calculation logic, security/paywall/storage/CI changes, architectural refactors, deep diff reviews, and adversarial QA audits.
   - `inherit`: Standard effort for typical UI features, bugfixes, and standard unit/E2E tests.
   - `flash`: Light/fast effort for routine lint/hygiene checks, copy/CSS tweaks, and basic smoke tests.
   - `flash_lite`: Minimal effort for trivial lookups or formatting verification.

---

## Step-by-Step Feature Building & Orchestration Workflow

1. **Plan & Document**:
   - Review architectural impact of new feature.
   - Update `ARCHITECTURE.md` if data flow or state structure changes.

2. **Develop Logic First**:
   - Write pure financial functions in `src/logic/`.
   - Keep calculations deterministic and decoupled from React state or UI.

3. **Develop UI Components**:
   - Create focused React components cleanly styled via `src/index.css`.

4. **Verify Production Build**:
   - Run `npx vite build` to confirm zero compilation or bundler errors.

5. **Dispatch Agent 2 (Isolated Code Reviewer)**:
   - Define (if not yet defined in the session) and invoke `agent-2-reviewer` with the selected `Model` tier.
   - Process Agent 2's improvements and any numbered review findings; if Agent 1 makes follow-up edits, re-verify `npx vite build` (and notify Agent 2 via `send_message` if significant).

6. **Dispatch Agent 3 (Isolated QA Engineer)**:
   - Once Agent 2 signs off, define/invoke `agent-3-tester` with the selected `Model` tier.
   - Agent 3 independently authors missing Vitest + Playwright tests and verifies `npm test` + `npm run check:governance` pass 100%. If regressions are found, Agent 1 fixes them and loops back.

7. **Commit & Push**:
   - After both Agent 2 and Agent 3 sign off, update `BUILD_LOG.md` / `CHANGELOG.md` as appropriate, commit using Conventional Commits, and push.
