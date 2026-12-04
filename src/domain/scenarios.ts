import type {
  AppState,
  Expense,
  LegacyAppStateInput,
  ScenarioConfig,
  ScenarioConfigInput,
  ScenarioIncomeOverrides
} from './types.ts';

function toNonNegativeNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, num) : fallback;
}

function normalizeSalaryOverride(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, num) : null;
}

function cloneIncomeOverrides(
  overrides?: Partial<{
    p1?: Partial<ScenarioIncomeOverrides['p1']>;
    p2?: Partial<ScenarioIncomeOverrides['p2']>;
  }> | null
): ScenarioIncomeOverrides {
  return {
    p1: {
      salary: normalizeSalaryOverride(overrides?.p1?.salary),
      salaryPercent: toNonNegativeNumber(overrides?.p1?.salaryPercent, 100)
    },
    p2: {
      salary: normalizeSalaryOverride(overrides?.p2?.salary),
      salaryPercent: toNonNegativeNumber(overrides?.p2?.salaryPercent, 100)
    }
  };
}

function generateScenarioId(): string {
  return `scen-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

export type ScenarioSnapshotInput = ScenarioConfigInput;

/**
 * Creates a deep-cloned, collision-safe scenario snapshot.
 */
export function createScenarioSnapshot(
  name = 'Custom Scenario',
  snapshot: ScenarioSnapshotInput | null = null,
  fallbackSavingsTarget = 1500
): ScenarioConfig {
  const trimmedName = typeof name === 'string' && name.trim() ? name.trim() : 'Custom Scenario';
  const safeFallbackSavings = toNonNegativeNumber(fallbackSavingsTarget, 1500);
  return {
    id: snapshot?.id || generateScenarioId(),
    name: trimmedName,
    presetKey: snapshot?.presetKey || 'custom',
    incomeOverrides: cloneIncomeOverrides(snapshot?.incomeOverrides),
    expensesOverride: Array.isArray(snapshot?.expensesOverride)
      ? snapshot.expensesOverride
          .filter((exp): exp is Expense => Boolean(exp && typeof exp === 'object'))
          .map((exp) => ({
            ...exp,
            amount: toNonNegativeNumber(exp.amount, 0)
          }))
      : null,
    savingsTargetMonthly: toNonNegativeNumber(snapshot?.savingsTargetMonthly, safeFallbackSavings)
  };
}

/**
 * Single canonical resolver for the active scenario across calculation, UI, and export layers.
 */
export function resolveActiveScenario(state: AppState): ScenarioConfig | null;
export function resolveActiveScenario(
  state: LegacyAppStateInput | null | undefined
): ScenarioConfig | ScenarioConfigInput | null;
export function resolveActiveScenario(
  state: AppState | LegacyAppStateInput | null | undefined
): ScenarioConfig | ScenarioConfigInput | null {
  if (!state || typeof state !== 'object') return null;

  const list = Array.isArray(state.scenarios) ? state.scenarios : [];
  if (list.length > 0) {
    return list.find((s) => s.id === state.activeScenarioId) || list[0];
  }

  const legacyScenario = 'scenario' in state ? state.scenario : undefined;
  if (legacyScenario && typeof legacyScenario === 'object') {
    return createScenarioSnapshot(
      legacyScenario.name || 'Scenario 1',
      {
        ...legacyScenario,
        id: legacyScenario.id || 'legacy-scen'
      },
      state.savingsTargetMonthly ?? 1500
    );
  }

  return null;
}

/**
 * Immutably updates the active scenario inside state.scenarios.
 */
export function updateActiveScenarioInState(
  state: AppState,
  updatedScenario: Partial<ScenarioConfig> | null | undefined
): AppState {
  const list =
    Array.isArray(state.scenarios) && state.scenarios.length > 0
      ? state.scenarios
      : [createScenarioSnapshot('Custom Scenario', null, state.savingsTargetMonthly)];

  const activeTarget = list.find((s) => s.id === state.activeScenarioId) || list[0];
  const activeId = activeTarget.id;
  const sanitizedUpdate: Partial<ScenarioConfig> =
    updatedScenario && typeof updatedScenario === 'object' ? { ...updatedScenario } : {};
  if (sanitizedUpdate.savingsTargetMonthly !== undefined) {
    sanitizedUpdate.savingsTargetMonthly = toNonNegativeNumber(
      sanitizedUpdate.savingsTargetMonthly,
      0
    );
  }
  const updatedList = list.map((s) =>
    s.id === activeId ? { ...s, ...sanitizedUpdate, id: s.id } : s
  );

  return {
    ...state,
    scenarios: updatedList,
    activeScenarioId: activeId
  };
}

/**
 * Appends a new scenario snapshot, activates it, and enables scenarioMode.
 */
export function addScenarioToState(
  state: AppState,
  name = 'Custom Scenario',
  snapshot: ScenarioSnapshotInput | null = null
): AppState {
  const newScen = createScenarioSnapshot(
    name,
    {
      ...snapshot,
      id: generateScenarioId()
    },
    state.savingsTargetMonthly ?? 1500
  );

  const existing = Array.isArray(state.scenarios) ? state.scenarios : [];

  return {
    ...state,
    scenarios: [...existing, newScen],
    activeScenarioId: newScen.id,
    scenarioMode: true
  };
}

/**
 * Deletes a scenario by ID while preserving the active scenario when deleting an inactive item.
 */
export function deleteScenarioFromState(state: AppState, id: string): AppState {
  const existing = Array.isArray(state.scenarios) ? state.scenarios : [];
  const filtered = existing.filter((s) => s.id !== id);

  if (filtered.length === 0) {
    const fallback = createScenarioSnapshot(
      'Baseline Scenario',
      { id: 'scen-1' },
      state.savingsTargetMonthly ?? 1500
    );
    return {
      ...state,
      scenarios: [fallback],
      activeScenarioId: fallback.id
    };
  }

  const stillActive = filtered.some((s) => s.id === state.activeScenarioId);
  const nextActiveId = stillActive ? state.activeScenarioId : filtered[0].id;

  return {
    ...state,
    scenarios: filtered,
    activeScenarioId: nextActiveId
  };
}

/**
 * Selects an existing scenario by ID and enables scenarioMode.
 */
export function selectScenarioInState(state: AppState, id: string): AppState {
  const existing = Array.isArray(state.scenarios) ? state.scenarios : [];
  const found = existing.find((s) => s.id === id);
  if (!found) return state;

  return {
    ...state,
    activeScenarioId: id,
    scenarioMode: true
  };
}
