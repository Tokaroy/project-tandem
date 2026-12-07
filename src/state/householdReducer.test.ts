import { describe, it, expect } from 'vitest';
import { householdReducer, HOUSEHOLD_ACTIONS } from './householdReducer.ts';
import { cloneDefaultAppState } from './schema.ts';

describe('state/householdReducer â€” Pure State Transitions & Guards', () => {
  it('handles UPDATE_PARTNERS and ignores invalid non-array payloads', () => {
    const initial = cloneDefaultAppState();
    const updatedPartners = [{ ...initial.partners[0], salary: 150000 }, initial.partners[1]];

    const next = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.UPDATE_PARTNERS,
      payload: updatedPartners
    });
    expect(next.partners[0].salary).toBe(150000);

    for (const invalidPayload of [null, undefined, 'bad', 123, {}]) {
      const guarded = householdReducer(initial, {
        type: HOUSEHOLD_ACTIONS.UPDATE_PARTNERS,
        payload: invalidPayload as never
      });
      expect(guarded.partners).toBe(initial.partners);
    }
  });

  it('handles UPDATE_EXPENSES and ignores invalid non-array payloads', () => {
    const initial = cloneDefaultAppState();
    const nextExpenses = [{ id: 'x1', label: 'Rent', amount: 2200, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }];

    const next = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.UPDATE_EXPENSES,
      payload: nextExpenses
    });
    expect(next.expenses).toEqual(nextExpenses);

    for (const invalidPayload of [null, undefined, 'bad', 42, {}]) {
      const guarded = householdReducer(initial, {
        type: HOUSEHOLD_ACTIONS.UPDATE_EXPENSES,
        payload: invalidPayload as never
      });
      expect(guarded.expenses).toBe(initial.expenses);
    }
  });

  it('handles SET_SAVINGS_TARGET with finite/non-negative sanitization', () => {
    const initial = cloneDefaultAppState();

    expect(
      householdReducer(initial, { type: HOUSEHOLD_ACTIONS.SET_SAVINGS_TARGET, payload: 2750 }).savingsTargetMonthly
    ).toBe(2750);

    expect(
      householdReducer(initial, { type: HOUSEHOLD_ACTIONS.SET_SAVINGS_TARGET, payload: '0' as never }).savingsTargetMonthly
    ).toBe(0);

    expect(
      householdReducer(initial, { type: HOUSEHOLD_ACTIONS.SET_SAVINGS_TARGET, payload: -500 }).savingsTargetMonthly
    ).toBe(0);

    for (const nonFinite of [Number.NaN, Infinity, -Infinity, undefined, 'abc']) {
      expect(
        householdReducer(initial, { type: HOUSEHOLD_ACTIONS.SET_SAVINGS_TARGET, payload: nonFinite as never }).savingsTargetMonthly
      ).toBe(0);
    }
  });

  it('handles TOGGLE_SCENARIO_MODE', () => {
    const initial = cloneDefaultAppState();
    expect(initial.scenarioMode).toBe(false);

    const enabled = householdReducer(initial, { type: HOUSEHOLD_ACTIONS.TOGGLE_SCENARIO_MODE });
    expect(enabled.scenarioMode).toBe(true);

    const disabled = householdReducer(enabled, { type: HOUSEHOLD_ACTIONS.TOGGLE_SCENARIO_MODE });
    expect(disabled.scenarioMode).toBe(false);
  });

  it('handles UPDATE_ACTIVE_SCENARIO without mutating ID or sibling scenarios', () => {
    const initial = cloneDefaultAppState();
    const next = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.UPDATE_ACTIVE_SCENARIO,
      payload: {
        id: 'tampered-id',
        name: 'Updated Leave',
        savingsTargetMonthly: 900
      }
    });

    expect(next.activeScenarioId).toBe('scen-1');
    expect(next.scenarios[0].id).toBe('scen-1');
    expect(next.scenarios[0].name).toBe('Updated Leave');
    expect(next.scenarios[0].savingsTargetMonthly).toBe(900);
    expect(next.scenarios[1]).toEqual(initial.scenarios[1]);
  });

  it('handles ADD_SCENARIO, SELECT_SCENARIO, and DELETE_SCENARIO transitions', () => {
    const initial = cloneDefaultAppState();

    const added = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.ADD_SCENARIO,
      payload: {
        name: 'Career Break',
        snapshot: {
          presetKey: 'custom',
          incomeOverrides: { p1: { salary: 100000, salaryPercent: 100 }, p2: { salary: 0, salaryPercent: 0 } },
          savingsTargetMonthly: 800
        }
      }
    });

    expect(added.scenarios).toHaveLength(3);
    expect(added.scenarioMode).toBe(true);
    const addedId = added.activeScenarioId;
    expect(added.scenarios[2].id).toBe(addedId);
    expect(added.scenarios[2].name).toBe('Career Break');

    // ADD_SCENARIO with missing payload uses safe defaults
    const addedDefault = householdReducer(added, { type: HOUSEHOLD_ACTIONS.ADD_SCENARIO });
    expect(addedDefault.scenarios).toHaveLength(4);
    expect(addedDefault.scenarios[3].name).toBe('Custom Scenario');

    // SELECT_SCENARIO switches activeScenarioId & enables scenarioMode; unknown ID is a no-op
    const selected = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.SELECT_SCENARIO,
      payload: 'scen-2'
    });
    expect(selected.activeScenarioId).toBe('scen-2');
    expect(selected.scenarioMode).toBe(true);

    const invalidSelect = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.SELECT_SCENARIO,
      payload: 'missing-id'
    });
    expect(invalidSelect).toBe(initial);

    // DELETE_SCENARIO removes inactive while keeping active, and generates fallback on last item
    const afterDeleteInactive = householdReducer(added, {
      type: HOUSEHOLD_ACTIONS.DELETE_SCENARIO,
      payload: 'scen-1'
    });
    expect(afterDeleteInactive.activeScenarioId).toBe(addedId);
    expect(afterDeleteInactive.scenarios).toHaveLength(2);

    const afterDeleteAll1 = householdReducer(afterDeleteInactive, {
      type: HOUSEHOLD_ACTIONS.DELETE_SCENARIO,
      payload: 'scen-2'
    });
    const afterDeleteAll2 = householdReducer(afterDeleteAll1, {
      type: HOUSEHOLD_ACTIONS.DELETE_SCENARIO,
      payload: addedId!
    });
    expect(afterDeleteAll2.scenarios).toHaveLength(1);
    expect(afterDeleteAll2.scenarios[0].id).toBe('scen-1');
    expect(afterDeleteAll2.scenarios[0].name).toBe('Baseline Scenario');
    expect(afterDeleteAll2.activeScenarioId).toBe('scen-1');
  });

  it('handles IMPORT_STATE by normalizing legacy payloads into schemaVersion 2', () => {
    const initial = cloneDefaultAppState();
    const imported = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.IMPORT_STATE,
      payload: {
        partners: [{ id: 'p1', name: 'Casey', salary: 160000 }],
        expenses: [{ id: 'x1', label: 'Rent', amount: 2800 }],
        scenario: {
          name: 'Imported Legacy Scenario',
          incomeOverrides: { p1: { salary: null, salaryPercent: 80 }, p2: { salary: null, salaryPercent: 100 } }
        }
      }
    });

    expect(imported.schemaVersion).toBe(2);
    expect('scenario' in imported).toBe(false);
    expect(imported.partners[0].name).toBe('Casey');
    expect(imported.scenarios[0].name).toBe('Imported Legacy Scenario');
  });

  it('handles CLOSE_MONTH upsert behavior, ascending sort order, field sanitization, and malformed monthKey guards', () => {
    const initial = cloneDefaultAppState();

    // Insert 2026-05 first, then 2026-03 -> should stay sorted ascending
    const afterMay = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.CLOSE_MONTH,
      payload: {
        monthKey: '2026-05',
        closedAt: '2026-05-31T10:00:00.000Z',
        netCashflowMonthly: 2000,
        savingsTargetMonthly: 1500,
        savedAmount: 1500,
        hitTarget: true
      }
    });
    const afterMarch = householdReducer(afterMay, {
      type: HOUSEHOLD_ACTIONS.CLOSE_MONTH,
      payload: {
        monthKey: ' 2026-03 ',
        closedAt: '',
        netCashflowMonthly: Number.NaN,
        savingsTargetMonthly: -500,
        savedAmount: Number.NaN,
        hitTarget: false
      }
    });

    expect(afterMarch.closedMonths).toHaveLength(2);
    expect(afterMarch.closedMonths.map((m) => m.monthKey)).toEqual(['2026-03', '2026-05']);
    expect(afterMarch.closedMonths[0].closedAt).toMatch(/^\d{4}-\d{2}-\d{2}T/);
    expect(afterMarch.closedMonths[0].netCashflowMonthly).toBe(0);
    expect(afterMarch.closedMonths[0].savingsTargetMonthly).toBe(0);
    expect(afterMarch.closedMonths[0].savedAmount).toBe(0);

    // Upsert existing 2026-05 without duplicating
    const afterUpsertMay = householdReducer(afterMarch, {
      type: HOUSEHOLD_ACTIONS.CLOSE_MONTH,
      payload: {
        monthKey: '2026-05',
        closedAt: '2026-05-31T23:59:00.000Z',
        netCashflowMonthly: -250,
        savingsTargetMonthly: 1500,
        savedAmount: 0,
        hitTarget: false
      }
    });

    expect(afterUpsertMay.closedMonths).toHaveLength(2);
    expect(afterUpsertMay.closedMonths.map((m) => m.monthKey)).toEqual(['2026-03', '2026-05']);
    expect(afterUpsertMay.closedMonths[1]).toEqual({
      monthKey: '2026-05',
      closedAt: '2026-05-31T23:59:00.000Z',
      netCashflowMonthly: -250,
      savingsTargetMonthly: 1500,
      savedAmount: 0,
      hitTarget: false
    });

    // Malformed / invalid monthKey payloads must be ignored and preserve state reference
    for (const badPayload of [
      null,
      undefined,
      '2026-05',
      {},
      { monthKey: null },
      { monthKey: '2026-00' },
      { monthKey: '2026-13' },
      { monthKey: '2026/05' },
      { monthKey: 'not-a-month' }
    ]) {
      const guarded = householdReducer(afterUpsertMay, {
        type: HOUSEHOLD_ACTIONS.CLOSE_MONTH,
        payload: badPayload as never
      });
      expect(guarded).toBe(afterUpsertMay);
    }
  });

  it('handles COMPLETE_ONBOARDING with custom payload and skip without payload', () => {
    const initial = cloneDefaultAppState();
    expect(initial.onboardingCompleted).toBe(false);

    // Skip flow (no payload): preserves partners & savings target, sets onboardingCompleted: true
    const skipped = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.COMPLETE_ONBOARDING
    });
    expect(skipped.onboardingCompleted).toBe(true);
    expect(skipped.partners).toBe(initial.partners);
    expect(skipped.savingsTargetMonthly).toBe(initial.savingsTargetMonthly);

    // Complete with custom payload: updates partners, sanitizes savings target, sets onboardingCompleted: true
    const customPartners = [
      { ...initial.partners[0], name: 'Maya', initials: 'MA', salary: 140000 },
      { ...initial.partners[1], name: 'Liam', initials: 'LI', salary: 100000 }
    ];
    const completed = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.COMPLETE_ONBOARDING,
      payload: {
        partners: customPartners,
        savingsTargetMonthly: 2200
      }
    });
    expect(completed.onboardingCompleted).toBe(true);
    expect(completed.partners).toEqual(customPartners);
    expect(completed.savingsTargetMonthly).toBe(2200);

    // Negative or non-finite savings target in payload is sanitized
    const negativeTarget = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.COMPLETE_ONBOARDING,
      payload: {
        savingsTargetMonthly: -500
      }
    });
    expect(negativeTarget.onboardingCompleted).toBe(true);
    expect(negativeTarget.savingsTargetMonthly).toBe(0);

    const nanTarget = householdReducer(initial, {
      type: HOUSEHOLD_ACTIONS.COMPLETE_ONBOARDING,
      payload: {
        savingsTargetMonthly: Number.NaN
      }
    });
    expect(nanTarget.onboardingCompleted).toBe(true);
    expect(nanTarget.savingsTargetMonthly).toBe(initial.savingsTargetMonthly);
  });

  it('returns original state reference on unknown or missing actions', () => {
    const initial = cloneDefaultAppState();
    expect(householdReducer(initial, { type: 'UNKNOWN_ACTION' } as never)).toBe(initial);
    expect(householdReducer(initial, null)).toBe(initial);
    expect(householdReducer(initial, undefined)).toBe(initial);
  });
});
