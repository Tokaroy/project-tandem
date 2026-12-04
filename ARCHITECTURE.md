# Technical Architecture & System Design

**Project**: Project Tandem  
**Author**: CTO & Engineering Team  
**Last Updated**: 2026-12-04

---

## 1. Architectural Overview & Design Principles

Project Tandem is engineered as a **client-side, local-first React 19 + Vite 8 web/PWA application** with zero backend infrastructure requirements.

### Core Principles
1. **Pure Domain & Calculation Layer (`src/domain/`, `src/logic/`)**: Financial calculations, expense classification, marginal bracket insights, and scenario state transforms are 100% pure functions with zero React or DOM imports.
2. **Immutable ATO Config (`src/config/atoTaxConfig.js`)**: Stage 3 income tax brackets, 2% Medicare levy, 12.0% Superannuation Guarantee, 15% super concessional tax, and HECS/HELP repayment brackets are isolated in configuration rather than embedded in UI or calculation code.
3. **Versioned Local-First State (`src/state/`)**: State is stored in `localStorage` (`project_tandem_app_v1`, migrating legacy `household_clarity_app_v1`) under `schemaVersion: 2`, managed by a pure `householdReducer` (`useHouseholdStore.js`) with cross-tab storage synchronization and strict backup payload validation.
4. **Runtime Resilience & PWA Caching**: Top-level and widget-level `ErrorBoundary` components prevent white-screen failures and offer one-click JSON safety recovery, while `public/sw.js` uses build-stamped cache versioning with Network-First HTML navigation and Cache-First hashed Vite assets.
5. **Reactive Live Recalculation & Code Splitting**: Memoized calculations (`useMemo`) run in $O(N)$ time ($<16\text{ms}$), and heavy Recharts visualizations are code-split via `React.lazy` + `Suspense`.

---

## 2. System Data Flow Diagram

```mermaid
flowchart TD
    subgraph State & Migration Layer
        A[localStorage Key: project_tandem_app_v1] -->|migrateAndNormalizeAppState v2| B(useHouseholdStore + householdReducer)
        C[DEFAULT_APP_STATE Defaults] -->|Fallback| B
        B -->|Persist & Sync| A
    end

    subgraph Pure Domain & Calculation Layer
        B --> D[calculateHousehold Pure Function]
        E[ATO_TAX_CONFIG Rates & Brackets] --> D
        E --> I1[insights.js & categories.js]
        D -->|Baseline Position| F[Baseline Financial Model]
        D -->|resolveActiveScenario| G[Scenario Financial Model]
        F & G --> H[Delta Engine: Scenario - Baseline]
        F --> I1
    end

    subgraph Presentation, Resilience & UI Layer
        EB[AppErrorBoundary] --> F & G & H
        F & G & H --> I[HeroDashboard & FinancialCopilot]
        F & G & H --> J[ScenarioEngine]
        F --> K[IncomeSection + Lazy PartnerTaxBarChart]
        F --> L[ExpenseSection + Lazy CashflowDonutChart]
        E --> M[AssumptionsModal]
        B --> N[ExportModal & Exporter Service]
    end

    subgraph User Interactions
        I & J & K & L & N -->|Reducer Actions| B
    end
```

---

## 3. Financial Calculation & Domain Specifications

### 3.1 Frequency Normalisation Matrix
All dollar amounts convert to exact annual figures first, then deannualise to monthly figures:

$$\text{Annual Amount} = \begin{cases} \text{Amount} \times 52 & \text{if Weekly} \\ \text{Amount} \times 26 & \text{if Fortnightly} \\ \text{Amount} \times 12 & \text{if Monthly} \\ \text{Amount} \times 1 & \text{if Annual} \end{cases}$$

$$\text{Monthly Amount} = \frac{\text{Annual Amount}}{12}$$

### 3.2 ATO Resident Income Tax, Medicare Levy & HECS/HELP
`calculateTaxAndLevy(taxableIncomeAnnual)` executes the Stage 3 piecewise tax function:

$$T(x) = \text{BaseTax}_k + (x - \text{Min}_k) \cdot \text{Rate}_k + (x \cdot 0.02)$$

Pre-tax salary sacrifice and tax deductions reduce `taxableIncomeAnnual`, while HECS/HELP compulsory repayments (`calculateHecsHelpRepayment`) evaluate against total repayment income (`grossIncomeAnnual`).

### 3.3 Spendable Cashflow vs. Superannuation Differentiation
Employer Superannuation Guarantee ($12.0\%$ default SG or fixed amount) plus net salary sacrifice contributions ($85\%$ after $15\%$ concessional fund tax) are tracked as long-term retirement wealth and **strictly excluded** from usable cash income:

$$\text{Usable Cash Income} = \text{Gross Cash Income} - T(x) - \text{HECS} - \text{Salary Sacrifice}$$

---

## 4. Scenario Engine & Versioned State Architecture

- **Single Canonical Store (`schemaVersion: 2`)**: `state.scenarios[]` + `state.activeScenarioId` is the single source of truth; legacy `v1` payloads (`state.scenario`) are automatically migrated on hydration or backup restore via `migrateAndNormalizeAppState`.
- **Virtual Branching (`src/domain/scenarios.js`)**: `resolveActiveScenario(state)` resolves the active scenario uniformly across `calculator.js`, `exporter.js`, `App.jsx`, and `ScenarioEngine.jsx` without mutating baseline income or expenses.
- **Delta Calculation**: $\Delta \text{Net Cashflow} = \text{Scenario Net Cashflow} - \text{Baseline Net Cashflow}$.

---

## 5. Performance, Resilience & Security

- **Client-Side Data Privacy**: All financial data remains on-device in `localStorage`. No third-party tracking or remote financial API calls are executed.
- **Bundle Optimization**: Lazy-loading `CashflowDonutChart` and `PartnerTaxBarChart` keeps the main entry chunk around $\approx 280\text{kB}$ ($\approx 84\text{kB}$ gzipped) while isolating Recharts into on-demand chunks.
- **PWA Offline Safety**: Vite's `stampServiceWorkerPlugin` injects a build hash into `dist/sw.js` on every build so stale caches are purged automatically and HTML navigations always prefer the network first.
