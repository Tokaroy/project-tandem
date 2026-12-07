import { describe, it, expect } from 'vitest';
import { calculateHouseholdMomentum, calculateOnTargetStreak } from './momentum.ts';
import type { ClosedMonthRecord, Partner, ScenarioConfig } from './types.ts';

function makeClosedMonth(monthKey: string, hitTarget = true, savedAmount = 1500): ClosedMonthRecord {
  return {
    monthKey,
    closedAt: `${monthKey}-28T00:00:00.000Z`,
    netCashflowMonthly: hitTarget ? 2200 : 800,
    savingsTargetMonthly: 1500,
    savedAmount,
    hitTarget
  };
}

function makePartner(overrides: Partial<Partner> = {}): Partner {
  return {
    id: 'p1',
    name: 'Alex',
    initials: 'AL',
    salary: 120000,
    salaryFrequency: 'annual',
    superMode: 'rate',
    superRate: 12,
    superFixedAmount: 0,
    superFixedFrequency: 'annual',
    hasHecsHelpDebt: false,
    salarySacrificeAmount: 0,
    salarySacrificeFrequency: 'monthly',
    taxDeductionsAnnual: 0,
    extraIncomes: [],
    ...overrides
  };
}

function makeScenario(id = 'scen-1', name = 'Rate Hike'): ScenarioConfig {
  return {
    id,
    name,
    presetKey: 'custom',
    incomeOverrides: {
      p1: { salary: null, salaryPercent: 100 },
      p2: { salary: null, salaryPercent: 100 }
    },
    expensesOverride: null,
    savingsTargetMonthly: 1500
  };
}

describe('domain/momentum — Streaks & Couple Progress Milestones', () => {
  describe('calculateOnTargetStreak', () => {
    it('returns 0 for empty, omitted, or non-array inputs', () => {
      expect(calculateOnTargetStreak()).toBe(0);
      expect(calculateOnTargetStreak([])).toBe(0);
      expect(calculateOnTargetStreak(null as never)).toBe(0);
      expect(calculateOnTargetStreak(undefined)).toBe(0);
      expect(calculateOnTargetStreak({} as never)).toBe(0);
    });

    it('ignores malformed monthKey values and null records safely', () => {
      expect(
        calculateOnTargetStreak([
          null as never,
          { monthKey: '' } as never,
          makeClosedMonth('invalid', true),
          makeClosedMonth('2026-00', true),
          makeClosedMonth('2026-13', true),
          makeClosedMonth('26-01', true),
          makeClosedMonth('2026-1', true)
        ])
      ).toBe(0);

      expect(
        calculateOnTargetStreak([
          makeClosedMonth('bad-key', true),
          makeClosedMonth(' 2026-04 ', true),
          makeClosedMonth('2026-05', true)
        ])
      ).toBe(2);
    });

    it('counts consecutive months across year rollover (2026-12 -> 2027-01)', () => {
      const streak = calculateOnTargetStreak([
        makeClosedMonth('2026-11', true),
        makeClosedMonth('2026-12', true),
        makeClosedMonth('2027-01', true)
      ]);
      expect(streak).toBe(3);
    });

    it('breaks streak on a missing calendar month gap', () => {
      const streak = calculateOnTargetStreak([
        makeClosedMonth('2026-09', true),
        makeClosedMonth('2026-10', true),
        // gap at 2026-11
        makeClosedMonth('2026-12', true),
        makeClosedMonth('2027-01', true)
      ]);
      expect(streak).toBe(2);
    });

    it('breaks streak when hitTarget is false on latest or intermediate month', () => {
      expect(
        calculateOnTargetStreak([
          makeClosedMonth('2026-10', true),
          makeClosedMonth('2026-11', true),
          makeClosedMonth('2026-12', false)
        ])
      ).toBe(0);

      expect(
        calculateOnTargetStreak([
          makeClosedMonth('2026-10', true),
          makeClosedMonth('2026-11', false),
          makeClosedMonth('2026-12', true),
          makeClosedMonth('2027-01', true)
        ])
      ).toBe(2);
    });

    it('deduplicates duplicate monthKey entries with latest entry winning', () => {
      // Latest entry upgrades false -> true
      expect(
        calculateOnTargetStreak([
          makeClosedMonth('2026-11', true),
          makeClosedMonth('2026-12', false),
          makeClosedMonth(' 2026-12 ', true)
        ])
      ).toBe(2);

      // Latest entry downgrades true -> false
      expect(
        calculateOnTargetStreak([
          makeClosedMonth('2026-11', true),
          makeClosedMonth('2026-12', true),
          makeClosedMonth('2026-12', false)
        ])
      ).toBe(0);
    });

    it('handles unordered input arrays deterministically', () => {
      const streak = calculateOnTargetStreak([
        makeClosedMonth('2027-01', true),
        makeClosedMonth('2026-10', false),
        makeClosedMonth('2026-12', true),
        makeClosedMonth('2026-11', true)
      ]);
      expect(streak).toBe(3);
    });
  });

  describe('calculateHouseholdMomentum', () => {
    it('evaluates all 5 milestones accurately when locked vs unlocked', () => {
      const locked = calculateHouseholdMomentum({
        netCashflowMonthly: 0,
        savingsTargetMonthly: 1500,
        onboardingCompleted: false,
        partners: [makePartner({ salarySacrificeAmount: 0 })],
        scenarios: [],
        closedMonths: []
      });

      expect(locked.totalCount).toBe(5);
      expect(locked.unlockedCount).toBe(0);
      expect(locked.progressPct).toBe(0);
      expect(locked.levelLabel).toBe('Getting Started');
      expect(locked.onTargetStreak).toBe(0);
      expect(locked.milestones.map((m) => m.id)).toEqual([
        'positive_surplus',
        'target_funded',
        'household_setup',
        'stress_tested',
        'first_closeout'
      ]);
      const setupMilestone = locked.milestones.find((m) => m.id === 'household_setup');
      expect(setupMilestone?.title).toBe('Household Setup');
      expect(setupMilestone?.actionLabel).toBe('Personalise in 60s');
      expect(setupMilestone?.actionTarget).toBe('onboarding');
      expect(locked.milestones.every((m) => !m.unlocked)).toBe(true);
      expect(locked.nextMilestone?.id).toBe('positive_surplus');
      expect(locked.nextMilestone?.actionTarget).toBe('expenses');

      const unlocked = calculateHouseholdMomentum({
        netCashflowMonthly: 1500, // exact equality with savingsTargetMonthly unlocks target_funded
        savingsTargetMonthly: 1500,
        onboardingCompleted: true,
        partners: [
          makePartner({ id: 'p1', salarySacrificeAmount: 0 }),
          makePartner({ id: 'p2', salarySacrificeAmount: 0 })
        ],
        scenarios: [makeScenario()],
        closedMonths: [makeClosedMonth('2026-12', true), makeClosedMonth('2027-01', true)]
      });

      expect(unlocked.unlockedCount).toBe(5);
      expect(unlocked.progressPct).toBe(100);
      expect(unlocked.levelLabel).toBe('Financial Clarity');
      expect(unlocked.onTargetStreak).toBe(2);
      expect(unlocked.milestones.every((m) => m.unlocked)).toBe(true);
      expect(unlocked.nextMilestone).toBeNull();
    });

    it('progresses level labels cleanly across 0, 1, 2, 3, 4, and 5 unlocked wins', () => {
      // 1 unlocked: positive_surplus only -> Getting Started (20%)
      const one = calculateHouseholdMomentum({
        netCashflowMonthly: 500,
        savingsTargetMonthly: 1500,
        partners: [makePartner()],
        scenarios: [],
        closedMonths: []
      });
      expect(one.unlockedCount).toBe(1);
      expect(one.progressPct).toBe(20);
      expect(one.levelLabel).toBe('Getting Started');
      expect(one.nextMilestone?.id).toBe('target_funded');

      // 2 unlocked: positive_surplus + target_funded -> Building Momentum (40%)
      const two = calculateHouseholdMomentum({
        netCashflowMonthly: 2000,
        savingsTargetMonthly: 1500,
        onboardingCompleted: false,
        partners: [makePartner()],
        scenarios: [],
        closedMonths: []
      });
      expect(two.unlockedCount).toBe(2);
      expect(two.progressPct).toBe(40);
      expect(two.levelLabel).toBe('Building Momentum');
      expect(two.nextMilestone?.id).toBe('household_setup');
      expect(two.nextMilestone?.actionLabel).toBe('Personalise in 60s');
      expect(two.nextMilestone?.actionTarget).toBe('onboarding');

      // 3 unlocked: + stress_tested -> Building Momentum (60%)
      const three = calculateHouseholdMomentum({
        netCashflowMonthly: 2000,
        savingsTargetMonthly: 1500,
        onboardingCompleted: false,
        partners: [makePartner()],
        scenarios: [makeScenario()],
        closedMonths: []
      });
      expect(three.unlockedCount).toBe(3);
      expect(three.progressPct).toBe(60);
      expect(three.levelLabel).toBe('Building Momentum');
      expect(three.nextMilestone?.id).toBe('household_setup');

      // 4 unlocked: + household_setup -> Strong Stride (80%)
      const four = calculateHouseholdMomentum({
        netCashflowMonthly: 2000,
        savingsTargetMonthly: 1500,
        onboardingCompleted: true,
        partners: [makePartner()],
        scenarios: [makeScenario()],
        closedMonths: []
      });
      expect(four.unlockedCount).toBe(4);
      expect(four.progressPct).toBe(80);
      expect(four.levelLabel).toBe('Strong Stride');
      expect(four.nextMilestone?.id).toBe('first_closeout');
      expect(four.nextMilestone?.actionTarget).toBe('close_month');

      // 5 unlocked: + first_closeout (even with hitTarget: false) -> Financial Clarity (100%)
      const five = calculateHouseholdMomentum({
        netCashflowMonthly: 2000,
        savingsTargetMonthly: 1500,
        onboardingCompleted: true,
        partners: [makePartner()],
        scenarios: [makeScenario()],
        closedMonths: [makeClosedMonth('2026-12', false, 500)]
      });
      expect(five.unlockedCount).toBe(5);
      expect(five.progressPct).toBe(100);
      expect(five.levelLabel).toBe('Financial Clarity');
      expect(five.onTargetStreak).toBe(0);
      expect(five.nextMilestone).toBeNull();
    });

    it('handles zero-target, negative cashflow, NaN, Infinity, and malformed collections safely', () => {
      // Zero savings target with positive cashflow unlocks both positive_surplus & target_funded
      const zeroTargetPositive = calculateHouseholdMomentum({
        netCashflowMonthly: 100,
        savingsTargetMonthly: 0
      });
      expect(zeroTargetPositive.milestones[0].unlocked).toBe(true);
      expect(zeroTargetPositive.milestones[1].unlocked).toBe(true);
      expect(zeroTargetPositive.unlockedCount).toBe(2);

      // Zero savings target with zero/negative cashflow keeps both locked
      const zeroTargetNegative = calculateHouseholdMomentum({
        netCashflowMonthly: -250,
        savingsTargetMonthly: 0
      });
      expect(zeroTargetNegative.milestones[0].unlocked).toBe(false);
      expect(zeroTargetNegative.milestones[1].unlocked).toBe(false);
      expect(zeroTargetNegative.unlockedCount).toBe(0);

      // Salary sacrifice alone does not unlock household_setup (neutral non-nudging milestone)
      const superOnly = calculateHouseholdMomentum({
        netCashflowMonthly: 0,
        savingsTargetMonthly: 1500,
        onboardingCompleted: false,
        partners: [makePartner({ salarySacrificeAmount: 500 })]
      });
      expect(superOnly.milestones.find((m) => m.id === 'household_setup')?.unlocked).toBe(false);
      expect(superOnly.unlockedCount).toBe(0);

      // Negative target clamped to 0, NaN/Infinity guarded safely
      const nonFinite = calculateHouseholdMomentum({
        netCashflowMonthly: Number.NaN,
        savingsTargetMonthly: Number.NEGATIVE_INFINITY,
        partners: [
          null as never,
          makePartner({ salarySacrificeAmount: Number.NaN }),
          makePartner({ id: 'p2', salarySacrificeAmount: Number.POSITIVE_INFINITY }),
          makePartner({ id: 'p3', salarySacrificeAmount: -500 })
        ],
        scenarios: null as never,
        closedMonths: null as never
      });

      expect(nonFinite.unlockedCount).toBe(0);
      expect(nonFinite.progressPct).toBe(0);
      expect(nonFinite.onTargetStreak).toBe(0);
      expect(nonFinite.levelLabel).toBe('Getting Started');
      expect(nonFinite.nextMilestone?.id).toBe('positive_surplus');
    });
  });
});
