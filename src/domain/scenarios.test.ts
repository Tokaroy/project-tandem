import { describe, it, expect } from 'vitest';
import {
  createScenarioSnapshot,
  resolveActiveScenario,
  updateActiveScenarioInState,
  addScenarioToState,
  deleteScenarioFromState,
  selectScenarioInState
} from './scenarios.ts';

describe('domain/scenarios â€” Canonical Scenario Lifecycle & Isolation', () => {
  describe('resolveActiveScenario', () => {
    it('resolves matching scenario by activeScenarioId in v2 state', () => {
      const state = {
        activeScenarioId: 'scen-2',
        scenarios: [
          { id: 'scen-1', name: 'First' },
          { id: 'scen-2', name: 'Second' }
        ]
      };

      expect(resolveActiveScenario(state)).toEqual({ id: 'scen-2', name: 'Second' });
    });

    it('falls back to scenarios[0] when activeScenarioId is missing or dangling', () => {
      const state = {
        activeScenarioId: 'non-existent-id',
        scenarios: [
          { id: 'scen-1', name: 'Fallback First' },
          { id: 'scen-2', name: 'Second' }
        ]
      };

      expect(resolveActiveScenario(state)).toEqual({ id: 'scen-1', name: 'Fallback First' });
      expect(resolveActiveScenario({ scenarios: [{ id: 's1', name: 'Only' }] })).toEqual({
        id: 's1',
        name: 'Only'
      });
    });

    it('falls back to legacy state.scenario when scenarios array is empty or absent', () => {
      const legacyState = {
        scenarios: [],
        scenario: {
          incomeOverrides: { p1: { salary: 100000, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 50 } },
          expensesOverride: null
        }
      };

      const resolved = resolveActiveScenario(legacyState)!;
      expect(resolved.id).toBe('legacy-scen');
      expect(resolved.name).toBe('Scenario 1');
      expect(resolved.incomeOverrides!.p2!.salaryPercent).toBe(50);
    });

    it('returns null for nullish, primitive, or empty state objects', () => {
      expect(resolveActiveScenario(null)).toBeNull();
      expect(resolveActiveScenario(undefined)).toBeNull();
      expect(resolveActiveScenario('bad' as never)).toBeNull();
      expect(resolveActiveScenario({})).toBeNull();
    });
  });

  describe('createScenarioSnapshot', () => {
    it('deep-clones incomeOverrides and expensesOverride for full mutation isolation', () => {
      const sourceSnapshot = {
        id: 'scen-custom',
        presetKey: 'mortgage_rise',
        incomeOverrides: {
          p1: { salary: 130000, salaryPercent: 100 },
          p2: { salary: null, salaryPercent: 60 }
        },
        expensesOverride: [
          { id: 'x1', label: 'Mortgage', amount: 4200, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
        ],
        savingsTargetMonthly: 0
      };

      const created = createScenarioSnapshot('  Rate Stress  ', sourceSnapshot, 1500);

      // Mutate source after creation
      sourceSnapshot.incomeOverrides.p1.salary = 999999;
      sourceSnapshot.expensesOverride[0].amount = 9999;
      sourceSnapshot.expensesOverride.push({ id: 'x2', label: 'Extra', amount: 500 } as never);

      expect(created.id).toBe('scen-custom');
      expect(created.name).toBe('Rate Stress');
      expect(created.presetKey).toBe('mortgage_rise');
      expect(created.incomeOverrides.p1.salary).toBe(130000);
      expect(created.expensesOverride).toHaveLength(1);
      expect(created.expensesOverride![0].amount).toBe(4200);
      // Explicit $0 savingsTargetMonthly must be preserved, not overwritten by fallback
      expect(created.savingsTargetMonthly).toBe(0);
    });

    it('sanitizes blank names, empty expensesOverride arrays, invalid entries, and negative amounts', () => {
      const emptyExpenses = createScenarioSnapshot('   ', {
        incomeOverrides: {
          p1: { salary: -500, salaryPercent: -10 },
          p2: { salary: '' as never, salaryPercent: Number.NaN }
        },
        expensesOverride: [null, 'bad', { id: 'x1', amount: -250 }] as never
      }, 1800);

      expect(emptyExpenses.name).toBe('Custom Scenario');
      expect(emptyExpenses.id).toMatch(/^scen-/);
      expect(emptyExpenses.incomeOverrides.p1).toEqual({ salary: 0, salaryPercent: 0 });
      expect(emptyExpenses.incomeOverrides.p2).toEqual({ salary: null, salaryPercent: 100 });
      expect(emptyExpenses.expensesOverride).toEqual([{ id: 'x1', amount: 0 }]);
      expect(emptyExpenses.savingsTargetMonthly).toBe(1800);

      const explicitZeroExpenses = createScenarioSnapshot('Zero Exp', { expensesOverride: [] });
      expect(explicitZeroExpenses.expensesOverride).toEqual([]);
    });
  });

  describe('updateActiveScenarioInState', () => {
    it('updates only the active scenario and enforces ID immutability', () => {
      const state = {
        savingsTargetMonthly: 1500,
        activeScenarioId: 'scen-2',
        scenarios: [
          { id: 'scen-1', name: 'One', savingsTargetMonthly: 1500 },
          { id: 'scen-2', name: 'Two', savingsTargetMonthly: 1500 }
        ]
      };

      const next = updateActiveScenarioInState(state as never, {
        id: 'spoofed-id',
        name: 'Two Updated',
        savingsTargetMonthly: 2200
      });

      expect(next.activeScenarioId).toBe('scen-2');
      expect(next.scenarios[0]).toEqual({ id: 'scen-1', name: 'One', savingsTargetMonthly: 1500 });
      expect(next.scenarios[1]).toEqual({ id: 'scen-2', name: 'Two Updated', savingsTargetMonthly: 2200 });
      expect(state.scenarios[1].name).toBe('Two');
    });

    it('recovers cleanly when activeScenarioId is dangling or scenarios is empty', () => {
      const danglingState = {
        savingsTargetMonthly: 1500,
        activeScenarioId: 'missing',
        scenarios: [{ id: 'scen-1', name: 'First' }]
      };
      const recovered = updateActiveScenarioInState(danglingState as never, { name: 'Patched First' });
      expect(recovered.activeScenarioId).toBe('scen-1');
      expect(recovered.scenarios[0].name).toBe('Patched First');

      const emptyState = { savingsTargetMonthly: 1700, activeScenarioId: null, scenarios: [] };
      const created = updateActiveScenarioInState(emptyState as never, { name: 'Bootstrap' });
      expect(created.scenarios).toHaveLength(1);
      expect(created.scenarios[0].name).toBe('Bootstrap');
      expect(created.activeScenarioId).toBe(created.scenarios[0].id);
    });
  });

  describe('addScenarioToState, deleteScenarioFromState, selectScenarioInState', () => {
    it('addScenarioToState appends a new snapshot with fresh ID, activates it, and enables scenarioMode', () => {
      const state = {
        savingsTargetMonthly: 1600,
        scenarioMode: false,
        activeScenarioId: 'scen-1',
        scenarios: [{ id: 'scen-1', name: 'Existing' }]
      };

      const next = addScenarioToState(state as never, 'New Plan', { id: 'scen-1', presetKey: 'single_income' });
      expect(next.scenarios).toHaveLength(2);
      expect(next.scenarios[1].id).not.toBe('scen-1');
      expect(next.scenarios[1].name).toBe('New Plan');
      expect(next.scenarios[1].presetKey).toBe('single_income');
      expect(next.scenarios[1].savingsTargetMonthly).toBe(1600);
      expect(next.activeScenarioId).toBe(next.scenarios[1].id);
      expect(next.scenarioMode).toBe(true);
    });

    it('deleteScenarioFromState preserves active scenario when deleting inactive, switches when deleting active, and falls back when deleting last', () => {
      const state = {
        savingsTargetMonthly: 1400,
        activeScenarioId: 'scen-2',
        scenarios: [
          { id: 'scen-1', name: 'One' },
          { id: 'scen-2', name: 'Two' },
          { id: 'scen-3', name: 'Three' }
        ]
      };

      // Deleting inactive keeps activeScenarioId = 'scen-2'
      const afterInactiveDelete = deleteScenarioFromState(state as never, 'scen-1');
      expect(afterInactiveDelete.scenarios.map((s) => s.id)).toEqual(['scen-2', 'scen-3']);
      expect(afterInactiveDelete.activeScenarioId).toBe('scen-2');

      // Deleting active switches to first remaining ('scen-3')
      const afterActiveDelete = deleteScenarioFromState(afterInactiveDelete, 'scen-2');
      expect(afterActiveDelete.scenarios.map((s) => s.id)).toEqual(['scen-3']);
      expect(afterActiveDelete.activeScenarioId).toBe('scen-3');

      // Deleting final scenario creates clean fallback scenario
      const afterFinalDelete = deleteScenarioFromState(afterActiveDelete, 'scen-3');
      expect(afterFinalDelete.scenarios).toHaveLength(1);
      expect(afterFinalDelete.scenarios[0].id).toBe('scen-1');
      expect(afterFinalDelete.scenarios[0].name).toBe('Baseline Scenario');
      expect(afterFinalDelete.scenarios[0].savingsTargetMonthly).toBe(1400);
      expect(afterFinalDelete.activeScenarioId).toBe('scen-1');
    });

    it('selectScenarioInState activates known scenarios and no-ops on unknown IDs', () => {
      const state = {
        scenarioMode: false,
        activeScenarioId: 'scen-1',
        scenarios: [
          { id: 'scen-1', name: 'One' },
          { id: 'scen-2', name: 'Two' }
        ]
      };

      const selected = selectScenarioInState(state as never, 'scen-2');
      expect(selected.activeScenarioId).toBe('scen-2');
      expect(selected.scenarioMode).toBe(true);

      const unknown = selectScenarioInState(state as never, 'does-not-exist');
      expect(unknown).toBe(state);
    });
  });
});
