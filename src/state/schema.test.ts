import { describe, it, expect } from 'vitest';
import {
  CURRENT_SCHEMA_VERSION,
  STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  cloneDefaultAppState,
  migrateAndNormalizeAppState,
  validateBackupPayload
} from './schema.ts';

describe('state/schema â€” Migration, Normalization & Backup Validation', () => {
  it('exposes canonical storage keys, schemaVersion 2, and isolated default clones', () => {
    expect(CURRENT_SCHEMA_VERSION).toBe(2);
    expect(STORAGE_KEY).toBe('project_tandem_app_v1');
    expect(LEGACY_STORAGE_KEY).toBe('household_clarity_app_v1');

    const a = cloneDefaultAppState();
    const b = cloneDefaultAppState();
    a.partners[0].salary = 999999;
    a.scenarios[0].incomeOverrides.p2.salaryPercent = 10;

    expect(a.schemaVersion).toBe(2);
    expect(b.partners[0].salary).toBe(120000);
    expect(b.scenarios[0].incomeOverrides.p2.salaryPercent).toBe(50);
  });

  describe('migrateAndNormalizeAppState', () => {
    it('migrates legacy v1 state with top-level scenario to schemaVersion 2 and removes top-level scenario', () => {
      const v1State = {
        partners: [
          { id: 'p1', name: 'Jamie', salary: 140000, salaryFrequency: 'annual', extraIncomes: [] },
          { id: 'p2', name: 'Morgan', salary: 90000, salaryFrequency: 'annual', extraIncomes: [] }
        ],
        expenses: [
          { id: 'x1', label: 'Mortgage', amount: 3500, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
        ],
        savingsTargetMonthly: 2000,
        scenarioMode: true,
        scenario: {
          name: 'Sabbatical',
          incomeOverrides: {
            p1: { salary: null, salaryPercent: 100 },
            p2: { salary: null, salaryPercent: 25 }
          },
          expensesOverride: null,
          savingsTargetMonthly: 1000
        }
      };

      const migrated = migrateAndNormalizeAppState(v1State);

      expect(migrated.schemaVersion).toBe(2);
      expect('scenario' in migrated).toBe(false);
      expect(migrated.scenarioMode).toBe(true);
      expect(migrated.savingsTargetMonthly).toBe(2000);
      expect(migrated.partners[0].name).toBe('Jamie');
      expect(migrated.partners[1].salary).toBe(90000);
      expect(migrated.scenarios).toHaveLength(1);
      expect(migrated.scenarios[0].name).toBe('Sabbatical');
      expect(migrated.scenarios[0].incomeOverrides.p2.salaryPercent).toBe(25);
      expect(migrated.scenarios[0].savingsTargetMonthly).toBe(1000);
      expect(migrated.activeScenarioId).toBe(migrated.scenarios[0].id);
    });

    it('returns default v2 state when input is null, undefined, primitive, or array', () => {
      const expected = cloneDefaultAppState();
      for (const badRoot of [null, undefined, 'string', 42, true, []]) {
        expect(migrateAndNormalizeAppState(badRoot)).toEqual(expected);
      }
    });

    it('guards against null stringification ("null") and primitive array items', () => {
      const normalized = migrateAndNormalizeAppState({
        partners: [
          {
            id: 'p1',
            name: null,
            extraIncomes: [{ id: 'e1', label: null, amount: 250 }, null, 123]
          },
          null
        ],
        expenses: [
          { id: 'x1', label: null, amount: 500 },
          null
        ],
        scenarios: [null]
      });

      expect(normalized.partners[0].name).toBe('Partner 1');
      expect(normalized.partners[0].extraIncomes[0].label).toBe('Extra Income');
      expect(normalized.partners[0].extraIncomes[1].label).toBe('Extra Income');
      expect(normalized.partners[1].name).toBe('Partner 2');
      expect(normalized.expenses[0].label).toBe('Expense');
      expect(normalized.expenses[1].label).toBe('Expense');
      expect(normalized.scenarios[0].name).toBe('Scenario 1');
    });

    it('clamps negative, NaN, and Infinity values on superRate and all monetary fields', () => {
      const normalized = migrateAndNormalizeAppState({
        partners: [
          {
            id: 'p1',
            name: 'Alex',
            salary: -80000,
            superMode: 'invalid-mode',
            superRate: -5,
            superFixedAmount: Number.NaN,
            salarySacrificeAmount: Infinity,
            taxDeductionsAnnual: -1200,
            extraIncomes: [
              { id: 'e1', label: 'Div', amount: -300 },
              { id: 'e2', label: 'Side', amount: Infinity }
            ]
          },
          {
            id: 'p2',
            name: 'Sam',
            salary: Infinity,
            superMode: 'fixed',
            superRate: Number.NaN,
            superFixedAmount: -100,
            salarySacrificeAmount: -50,
            taxDeductionsAnnual: Number.NaN
          }
        ],
        expenses: [
          { id: 'x1', label: 'Negative', amount: -400 },
          { id: 'x2', label: 'Infinite', amount: Infinity },
          { id: 'x3', label: 'NaN', amount: Number.NaN }
        ],
        savingsTargetMonthly: -1000,
        activeScenarioId: 'dangling-scenario-id',
        scenarios: [
          { id: 'scen-real', name: 'Valid Scenario', savingsTargetMonthly: -250 }
        ]
      });

      expect(normalized.partners[0].salary).toBe(0);
      expect(normalized.partners[0].superMode).toBe('rate');
      expect(normalized.partners[0].superRate).toBe(0);
      expect(normalized.partners[0].superFixedAmount).toBe(0);
      expect(normalized.partners[0].salarySacrificeAmount).toBe(0);
      expect(normalized.partners[0].taxDeductionsAnnual).toBe(0);
      expect(normalized.partners[0].extraIncomes[0].amount).toBe(0);
      expect(normalized.partners[0].extraIncomes[1].amount).toBe(0);

      expect(normalized.partners[1].salary).toBe(0);
      expect(normalized.partners[1].superMode).toBe('fixed');
      expect(normalized.partners[1].superRate).toBe(12);
      expect(normalized.partners[1].superFixedAmount).toBe(0);
      expect(normalized.partners[1].salarySacrificeAmount).toBe(0);
      expect(normalized.partners[1].taxDeductionsAnnual).toBe(0);

      expect(normalized.expenses.map((e) => e.amount)).toEqual([0, 0, 0]);
      expect(normalized.savingsTargetMonthly).toBe(0);
      expect(normalized.activeScenarioId).toBe('scen-real');
      expect(normalized.scenarios[0].savingsTargetMonthly).toBe(0);
    });

    it('normalizes closedMonths: filters invalid monthKeys, deduplicates, sorts ascending, and sanitizes numeric fields', () => {
      const normalized = migrateAndNormalizeAppState({
        closedMonths: [
          null,
          'bad-entry',
          { monthKey: '2026-00', savedAmount: 1000, hitTarget: true },
          { monthKey: '2026-13', savedAmount: 1000, hitTarget: true },
          { monthKey: '26-05', savedAmount: 1000, hitTarget: true },
          {
            monthKey: '2026-05',
            closedAt: '2026-05-30T00:00:00.000Z',
            netCashflowMonthly: 1800,
            savingsTargetMonthly: 1500,
            savedAmount: 1500,
            hitTarget: true
          },
          {
            monthKey: '2026-01',
            closedAt: 123 as never,
            netCashflowMonthly: Number.NaN,
            savingsTargetMonthly: -200,
            savedAmount: Infinity,
            hitTarget: 0 as never
          },
          {
            monthKey: ' 2026-05 ',
            closedAt: '2026-05-31T00:00:00.000Z',
            netCashflowMonthly: -350,
            savingsTargetMonthly: 1500,
            savedAmount: -100,
            hitTarget: false
          }
        ]
      });

      expect(normalized.closedMonths).toEqual([
        {
          monthKey: '2026-01',
          closedAt: '',
          netCashflowMonthly: 0,
          savingsTargetMonthly: 0,
          savedAmount: 0,
          hitTarget: false
        },
        {
          monthKey: '2026-05',
          closedAt: '2026-05-31T00:00:00.000Z',
          netCashflowMonthly: -350,
          savingsTargetMonthly: 1500,
          savedAmount: 0,
          hitTarget: false
        }
      ]);

      const nonArrayClosedMonths = migrateAndNormalizeAppState({
        closedMonths: { '2026-01': {} } as never
      });
      expect(nonArrayClosedMonths.closedMonths).toEqual([]);
    });

    it('handles onboardingCompleted defaults and migration: fresh default is false, legacy missing flag is true, explicit boolean is preserved', () => {
      const fresh = cloneDefaultAppState();
      expect(fresh.onboardingCompleted).toBe(false);

      // Legacy saved state missing onboardingCompleted defaults to true so returning users are never interrupted
      const legacyMissing = migrateAndNormalizeAppState({
        partners: fresh.partners,
        expenses: fresh.expenses,
        savingsTargetMonthly: 1500
      });
      expect(legacyMissing.onboardingCompleted).toBe(true);

      // Explicit false is preserved
      const explicitFalse = migrateAndNormalizeAppState({
        partners: fresh.partners,
        expenses: fresh.expenses,
        onboardingCompleted: false
      });
      expect(explicitFalse.onboardingCompleted).toBe(false);

      // Explicit true is preserved
      const explicitTrue = migrateAndNormalizeAppState({
        partners: fresh.partners,
        expenses: fresh.expenses,
        onboardingCompleted: true
      });
      expect(explicitTrue.onboardingCompleted).toBe(true);

      // Non-boolean malformed value falls back safely to true
      const malformed = migrateAndNormalizeAppState({
        partners: fresh.partners,
        expenses: fresh.expenses,
        onboardingCompleted: 'nope' as never
      });
      expect(malformed.onboardingCompleted).toBe(true);
    });
  });

  describe('validateBackupPayload', () => {
    it('rejects null, primitives, arrays, wrapped nulls, and missing partners/expenses arrays', () => {
      const invalidPayloads = [
        null,
        undefined,
        'string',
        123,
        true,
        [],
        {},
        { state: null },
        { state: [] },
        { state: 'bad' },
        { partners: [] },
        { expenses: [] },
        { partners: {}, expenses: [] },
        { partners: [], expenses: {} }
      ];

      for (const payload of invalidPayloads) {
        const result = validateBackupPayload(payload);
        expect(result.valid).toBe(false);
        expect(result.error).toMatch(/Invalid backup file structure/i);
      }
    });

    it('accepts both wrapped and raw backup payloads and normalizes to schemaVersion 2', () => {
      const rawPayload = {
        partners: [{ id: 'p1', name: 'Alex', salary: 100000 }],
        expenses: [{ id: 'x1', label: 'Rent', amount: 2500 }],
        scenario: {
          name: 'Legacy Backup Scenario',
          incomeOverrides: { p1: { salary: 80000, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 100 } }
        }
      };

      const rawRes = validateBackupPayload(rawPayload);
      expect(rawRes.valid).toBe(true);
      expect(rawRes.state!.schemaVersion).toBe(2);
      expect('scenario' in rawRes.state!).toBe(false);
      expect(rawRes.state!.scenarios[0].name).toBe('Legacy Backup Scenario');

      const wrappedRes = validateBackupPayload({
        version: '1.3.1',
        appName: 'Project Tandem',
        state: rawPayload
      });
      expect(wrappedRes.valid).toBe(true);
      expect(wrappedRes.state).toEqual(rawRes.state);
    });
  });
});
