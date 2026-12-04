function toNonNegativeNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, num) : fallback;
}

function normalizeSalaryOverride(value) {
  if (value === null || value === undefined || value === '') return null;
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, num) : null;
}

function cloneIncomeOverrides(overrides) {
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

function generateScenarioId() {
  return `scen-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Creates a deep-cloned, collision-safe scenario snapshot.
 */
export function createScenarioSnapshot(name = 'Custom Scenario', snapshot = null, fallbackSavingsTarget = 1500) {
  const trimmedName = typeof name === 'string' && name.trim() ? name.trim() : 'Custom Scenario';
  const safeFallbackSavings = toNonNegativeNumber(fallbackSavingsTarget, 1500);
  return {
    id: snapshot?.id || generateScenarioId(),
    name: trimmedName,
    presetKey: snapshot?.presetKey || 'custom',
    incomeOverrides: cloneIncomeOverrides(snapshot?.incomeOverrides),
    expensesOverride: Array.isArray(snapshot?.expensesOverride)
      ? snapshot.expensesOverride
          .filter((exp) => exp && typeof exp === 'object')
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
export function resolveActiveScenario(state) {
  if (!state || typeof state !== 'object') return null;

  const list = Array.isArray(state.scenarios) ? state.scenarios : [];
  if (list.length > 0) {
    return list.find((s) => s.id === state.activeScenarioId) || list[0];
  }

  if (state.scenario && typeof state.scenario === 'object') {
    return {
      id: state.scenario.id || 'legacy-scen',
      name: state.scenario.name || 'Scenario 1',
      ...state.scenario
    };
  }

  return null;
}

/**
 * Immutably updates the active scenario inside state.scenarios.
 */
export function updateActiveScenarioInState(state, updatedScenario) {
  const list = Array.isArray(state.scenarios) && state.scenarios.length > 0
    ? state.scenarios
    : [createScenarioSnapshot('Custom Scenario', null, state.savingsTargetMonthly)];

  const activeTarget = list.find((s) => s.id === state.activeScenarioId) || list[0];
  const activeId = activeTarget.id;
  const updatedList = list.map((s) =>
    s.id === activeId ? { ...s, ...(updatedScenario || {}), id: s.id } : s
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
export function addScenarioToState(state, name = 'Custom Scenario', snapshot = null) {
  const newScen = createScenarioSnapshot(name, {
    ...snapshot,
    id: generateScenarioId()
  }, state.savingsTargetMonthly ?? 1500);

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
export function deleteScenarioFromState(state, id) {
  const existing = Array.isArray(state.scenarios) ? state.scenarios : [];
  const filtered = existing.filter((s) => s.id !== id);

  if (filtered.length === 0) {
    const fallback = createScenarioSnapshot('Baseline Scenario', { id: 'scen-1' }, state.savingsTargetMonthly ?? 1500);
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
export function selectScenarioInState(state, id) {
  const existing = Array.isArray(state.scenarios) ? state.scenarios : [];
  const found = existing.find((s) => s.id === id);
  if (!found) return state;

  return {
    ...state,
    activeScenarioId: id,
    scenarioMode: true
  };
}
