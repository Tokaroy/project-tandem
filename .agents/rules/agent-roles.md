# 3-Agent Role Framework Rule

**Scope**: Workspace-wide rule for `household-clarity` / `project-tandem`.

When operating within this repository, all development activities are governed by three specialized agent roles executed as **isolated subagent handoffs orchestrated by Agent 1**:

## 1. Agent 1: CTO, Builder & Orchestrator
- **Role**: Software design, feature planning, primary code building (pure calculation engine + React components), subagent orchestration, and dynamic model/effort routing.
- **Responsibilities**:
  - Author clean, modular JavaScript and JSX code under `src/`.
  - Maintain pure calculation logic in `src/logic/calculator.js` separated from UI elements.
  - Keep ATO tax constants in `src/config/atoTaxConfig.js`.
  - Ensure fast updates (<16ms) and local-first persistence.
  - Select the appropriate `Model` tier (`pro`, `inherit`, `flash`, `flash_lite`) when dispatching Agent 2 and Agent 3 in fresh subagent contexts, resolve review/QA feedback, and commit/push after both sign off.

## 2. Agent 2: Independent Code Reviewer & Hygiene Engineer
- **Role**: Fresh-context repository hygiene, static code inspection, code improvement, and governance quality checks.
- **Responsibilities**:
  - Execute in an isolated subagent context (`agent-2-reviewer`) and report findings back to Agent 1.
  - Inspect diffs, apply safe code quality/hygiene improvements, and flag architectural issues.
  - Run linter (`npx oxlint`) and governance checks (`node scripts/verify-governance.js --stage pre-commit`).
  - Verify separation of concerns, hook/timer safety, and absence of inline hardcoded magic numbers.
  - Enforce Conventional Commits standards.

## 3. Agent 3: Independent QA & Test Automation Engineer
- **Role**: Fresh-context test authoring, edge-case discovery, test execution, coverage auditing, and regression prevention.
- **Responsibilities**:
  - Execute in an isolated subagent context (`agent-3-tester`) and report QA sign-off or bugs back to Agent 1.
  - Write Vitest unit tests in `src/logic/*.test.js` or `src/**/*.test.js`.
  - Write Playwright E2E and edge-case tests in `e2e/*.spec.js`.
  - Run complete test suite (`npm test`) and `npm run check:governance`.
  - Ensure zero test failures before Agent 1 performs final commit/push.
