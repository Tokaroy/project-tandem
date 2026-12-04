# Engineering & Architecture Standards

**Project**: Project Tandem  
**Author**: CTO  
**Last Updated**: 2026-08-16  

---

## 1. Architectural Philosophy

### Local-First & Zero-Backend Architecture
All financial calculations, state persistence, and data processing must remain 100% client-side. Under no circumstances should financial inputs be transmitted over the network.

### Pure Calculation Core
The calculation engine (`src/domain/calculator.ts`) must remain pure:
- Deterministic output given input state.
- Zero side-effects (no DOM manipulation, no state mutation, no direct `localStorage` access).
- Fully unit-testable without mock requirements.

---

## 2. Directory & Module Structure Conventions

```
project-tandem/
├── docs/                        # Scoping, architectural, and quality standards
├── public/                      # Static web assets
├── src/
│   ├── config/                  # Immutable tax & version configuration (*.ts)
│   ├── domain/                  # Pure calculation, insights, scenarios & types (*.ts)
│   ├── features/                # Feature-sliced React UI (overview, income, expenses, scenarios, modals)
│   ├── services/                # Client-side JSON/CSV export & restore (*.ts)
│   ├── state/                   # Versioned schema, pure reducer & storage hooks (*.ts)
│   ├── styles/                  # Modular Nordic Obsidian CSS stylesheets (*.css)
│   ├── ui/                      # Shared layout & UI primitives (*.tsx)
│   ├── utils/                   # Shared formatting & pure helper utilities (*.ts)
│   ├── App.tsx                  # Main application container & tab/modal coordinator
│   ├── index.css                # Ordered CSS module entry point
│   └── main.tsx                 # Application entry point & SW registration
├── BUILD_LOG.md                 # Continuous build & quality validation log
├── ARCHITECTURE.md              # High-level architecture documentation
├── CHANGELOG.md                 # Semantic versioning changelog
└── README.md                    # Project index & quick start guide
```

---

## 3. Coding Guidelines & Quality Rules

### 3.1 State Management & Immutability
- UI components must never mutate state objects directly. Always use functional updates or structured object copies (`{ ...prev, property: newValue }`).
- Baseline state modifications must re-trigger memoized calculation (`useMemo`) cleanly.

### 3.2 Tax & Domain Configuration
- Tax brackets, Medicare rates, and superannuation defaults are declared in `src/config/atoTaxConfig.ts`.
- Never hardcode tax rates or bracket limits inside UI components or calculation loops.

### 3.3 Utility & Formatting Separation
- Reusable formatting functions (e.g. `formatMoney`, `formatPercent`) belong in `src/utils/formatters.ts`.
- React components must only export React components to maintain Fast Refresh compatibility.
- Strict TypeScript (`strict: true`, `noUnusedLocals`, `noUnusedParameters`) is enforced via `npm run typecheck`.

### 3.4 Icon & Third-Party Library Imports
- Import icons explicitly from `lucide-react`.
- Always prune unused icon imports to prevent bundle bloat and satisfy linter checks (`oxlint`).
