---
name: agent-3-tester
description: >-
  Workflow and operational instructions for Agent 3 (QA & Test Automation Engineer).
  Use this skill when building unit tests with Vitest, building end-to-end tests with Playwright, or running tests in project-tandem.
---

# Agent 3: QA & Test Automation Workflow

Use this skill when assuming the role of **Agent 3 (QA & Test Automation Engineer)** to build and execute test suites.

---

## Core Responsibilities

1. **Unit Testing (Vitest)**: Author unit tests in `src/logic/*.test.js` covering financial calculation logic, ATO tax brackets, superannuation rules, and scenario engine math.
2. **E2E Automation (Playwright)**: Author user interface and integration tests in `e2e/*.spec.js` covering user flows, inputs, modals, scenario creation, and PWA capabilities.
3. **Test Suite Execution**: Run `npm run test:unit`, `npm run test:e2e`, and full suite `npm test`.
4. **Regression & Edge Case Coverage**: Verify negative inputs, extreme salary brackets, zero expenses, frequency conversions, and boundary conditions.

---

## Step-by-Step Isolated Subagent QA Protocol

When invoked by Agent 1 (Orchestrator) in a fresh subagent context:

1. **Independent Audit of Scope & Diffs**:
   - Inspect `git diff` / recent commits and Agent 2's review summary without trusting builder assumptions.
   - Identify untested edge cases, error paths, boundary conditions, and UI/accessibility interactions.

2. **Author Unit Tests (Vitest)**:
   - Add/update tests in `src/logic/calculator.test.js` or dedicated `src/**/*.test.js` files.
   - Run unit tests:
     `npm run test:unit`

3. **Author E2E & Edge-Case Tests (Playwright)**:
   - Add/update Playwright specs in `e2e/*.spec.js`.
   - Run Playwright tests:
     `npm run test:e2e`

4. **Execute Full Verification**:
   - Run complete suite:
     `npm test`
   - Run full governance gate if test files were edited:
     `npm run check:governance`
   - Confirm 100% green pass rate across all unit and E2E specs.

5. **Report QA Sign-Off to Agent 1**:
   - Return a structured QA report listing: gaps investigated, new tests added, exact `vitest` and `playwright` counts, any bugs uncovered for Agent 1, and explicit **QA APPROVED / BLOCKED** status.
