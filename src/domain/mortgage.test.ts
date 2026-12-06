import { describe, it, expect } from 'vitest';
import {
  MORTGAGE_HIKE_STEPS,
  calculateMonthlyMortgageRepayment,
  calculateMortgageRateStress,
  buildMortgageStressLadder
} from './mortgage.ts';

function expectedAmortizedRepayment(balance: number, annualRate: number, years: number): number {
  const monthlyRate = annualRate / 100 / 12;
  const months = years * 12;
  const factor = Math.pow(1 + monthlyRate, months);
  return balance * ((monthlyRate * factor) / (factor - 1));
}

describe('domain/mortgage — P&I Amortization & Rate Hike Stress-Tester', () => {
  describe('calculateMonthlyMortgageRepayment', () => {
    it('computes exact Australian monthly P&I amortization for $650,000 at 6.25% over 25 years', () => {
      const repayment = calculateMonthlyMortgageRepayment(650000, 6.25, 25);
      const expected = expectedAmortizedRepayment(650000, 6.25, 25);
      expect(repayment).toBeCloseTo(expected, 8);
      expect(repayment).toBeCloseTo(4287.85, 2);
    });

    it('computes exact repayment after +1.00% hike to 7.25%', () => {
      const stressed = calculateMonthlyMortgageRepayment(650000, 7.25, 25);
      const expected = expectedAmortizedRepayment(650000, 7.25, 25);
      expect(stressed).toBeCloseTo(expected, 8);
      expect(stressed).toBeCloseTo(4698.24, 2);
    });

    it('supports stressed annual rates above the 30% base cap up to 40%', () => {
      const at30 = calculateMonthlyMortgageRepayment(650000, 30, 25);
      const at35 = calculateMonthlyMortgageRepayment(650000, 35, 25);
      const at40 = calculateMonthlyMortgageRepayment(650000, 40, 25);
      const at45Clamped = calculateMonthlyMortgageRepayment(650000, 45, 25);

      expect(at35).toBeCloseTo(expectedAmortizedRepayment(650000, 35, 25), 6);
      expect(at40).toBeCloseTo(expectedAmortizedRepayment(650000, 40, 25), 6);
      expect(at35).toBeGreaterThan(at30);
      expect(at40).toBeGreaterThan(at35);
      expect(at45Clamped).toBe(at40);
    });

    it('handles 0% interest rate cleanly as balance / (years * 12)', () => {
      expect(calculateMonthlyMortgageRepayment(600000, 0, 25)).toBe(600000 / (25 * 12));
      expect(calculateMonthlyMortgageRepayment(650000, 0, 25)).toBeCloseTo(650000 / 300, 10);
    });

    it('returns 0 when loan balance or remaining years is 0', () => {
      expect(calculateMonthlyMortgageRepayment(0, 6.25, 25)).toBe(0);
      expect(calculateMonthlyMortgageRepayment(650000, 6.25, 0)).toBe(0);
      expect(calculateMonthlyMortgageRepayment(0, 0, 0)).toBe(0);
    });

    it('clamps negative, NaN, Infinity, null, and empty-string inputs without NaN or Infinity', () => {
      const badInputs: Array<[unknown, unknown, unknown]> = [
        [-650000, 6.25, 25],
        [650000, -5, 25],
        [650000, 6.25, -10],
        [Number.NaN, 6.25, 25],
        [650000, Number.NaN, 25],
        [650000, 6.25, Number.NaN],
        [Number.POSITIVE_INFINITY, 6.25, 25],
        [650000, Number.NEGATIVE_INFINITY, 25],
        [650000, 6.25, Number.POSITIVE_INFINITY],
        [null, 6.25, 25],
        [650000, null, 25],
        [650000, 6.25, null],
        ['', 6.25, 25],
        [650000, '   ', 25],
        [650000, 6.25, ''],
        [true, false, undefined]
      ];

      for (const [bal, rate, yrs] of badInputs) {
        const res = calculateMonthlyMortgageRepayment(
          bal as number,
          rate as number,
          yrs as number
        );
        expect(Number.isFinite(res)).toBe(true);
        expect(res).toBeGreaterThanOrEqual(0);
      }

      // Negative rate clamps to 0%, yielding balance / (years * 12)
      expect(calculateMonthlyMortgageRepayment(600000, -5, 25)).toBe(2000);
      // Negative balance or years clamps to 0
      expect(calculateMonthlyMortgageRepayment(-650000, 6.25, 25)).toBe(0);
      expect(calculateMonthlyMortgageRepayment(650000, 6.25, -10)).toBe(0);
    });

    it('enforces upper bounds on loan balance ($100M) and remaining term (50 yrs)', () => {
      const atMax = calculateMonthlyMortgageRepayment(100_000_000, 6.25, 50);
      const overMax = calculateMonthlyMortgageRepayment(500_000_000, 6.25, 120);
      expect(overMax).toBe(atMax);
      expect(Number.isFinite(overMax)).toBe(true);
    });
  });

  describe('calculateMortgageRateStress', () => {
    it('calculates exact monthly shock, annual impact, and buffer clearance for $650k @ 6.25% + 1.00%', () => {
      const result = calculateMortgageRateStress({
        loanBalance: 650000,
        currentRatePercent: 6.25,
        rateHikePercent: 1.0,
        remainingYears: 25,
        baselineNetCashflowMonthly: 2200,
        savingsTargetMonthly: 1500
      });

      const expectedBase = expectedAmortizedRepayment(650000, 6.25, 25);
      const expectedStressed = expectedAmortizedRepayment(650000, 7.25, 25);
      const expectedIncrease = expectedStressed - expectedBase;

      expect(result.stressedRatePercent).toBeCloseTo(7.25, 10);
      expect(result.baseMonthlyRepayment).toBeCloseTo(expectedBase, 8);
      expect(result.stressedMonthlyRepayment).toBeCloseTo(expectedStressed, 8);
      expect(result.monthlyIncrease).toBeCloseTo(expectedIncrease, 8);
      expect(result.monthlyIncrease).toBeCloseTo(410.39, 2);
      expect(result.annualIncrease).toBeCloseTo(expectedIncrease * 12, 8);
      expect(result.stressedNetCashflowMonthly).toBeCloseTo(2200 - expectedIncrease, 8);
      expect(result.clearsSavingsTarget).toBe(true);
      expect(result.shortfallMonthly).toBe(0);
    });

    it('calculates shortfallMonthly accurately when stressed net cashflow falls below savings target', () => {
      const result = calculateMortgageRateStress({
        loanBalance: 650000,
        currentRatePercent: 6.25,
        rateHikePercent: 1.0,
        remainingYears: 25,
        baselineNetCashflowMonthly: 1700,
        savingsTargetMonthly: 1500
      });

      expect(result.clearsSavingsTarget).toBe(false);
      expect(result.stressedNetCashflowMonthly).toBeCloseTo(1700 - result.monthlyIncrease, 8);
      expect(result.shortfallMonthly).toBeCloseTo(result.monthlyIncrease - 200, 8);
      expect(result.shortfallMonthly).toBeCloseTo(210.39, 2);
    });

    it('allows stressedRatePercent up to 40% (30% base cap + 10% hike cap)', () => {
      const result = calculateMortgageRateStress({
        loanBalance: 650000,
        currentRatePercent: 35,
        rateHikePercent: 12,
        remainingYears: 25
      });

      expect(result.currentRatePercent).toBe(30);
      expect(result.rateHikePercent).toBe(10);
      expect(result.stressedRatePercent).toBe(40);
      expect(result.stressedMonthlyRepayment).toBeCloseTo(
        expectedAmortizedRepayment(650000, 40, 25),
        6
      );
      expect(result.monthlyIncrease).toBeGreaterThan(0);
    });

    it('handles 0% base rate with positive hike and zero balance/term edge cases', () => {
      const zeroBaseRate = calculateMortgageRateStress({
        loanBalance: 600000,
        currentRatePercent: 0,
        rateHikePercent: 1.0,
        remainingYears: 25,
        baselineNetCashflowMonthly: 2000,
        savingsTargetMonthly: 1500
      });
      expect(zeroBaseRate.baseMonthlyRepayment).toBe(2000);
      expect(zeroBaseRate.stressedMonthlyRepayment).toBeCloseTo(
        expectedAmortizedRepayment(600000, 1.0, 25),
        8
      );
      expect(zeroBaseRate.monthlyIncrease).toBeGreaterThan(0);

      const zeroBalance = calculateMortgageRateStress({
        loanBalance: 0,
        currentRatePercent: 6.25,
        rateHikePercent: 2.0,
        remainingYears: 25,
        baselineNetCashflowMonthly: 1500,
        savingsTargetMonthly: 1500
      });
      expect(zeroBalance.baseMonthlyRepayment).toBe(0);
      expect(zeroBalance.stressedMonthlyRepayment).toBe(0);
      expect(zeroBalance.monthlyIncrease).toBe(0);
      expect(zeroBalance.annualIncrease).toBe(0);
      expect(zeroBalance.clearsSavingsTarget).toBe(true);
      expect(zeroBalance.shortfallMonthly).toBe(0);

      const zeroYears = calculateMortgageRateStress({
        loanBalance: 650000,
        currentRatePercent: 6.25,
        rateHikePercent: 2.0,
        remainingYears: 0,
        baselineNetCashflowMonthly: 1000,
        savingsTargetMonthly: 1500
      });
      expect(zeroYears.monthlyIncrease).toBe(0);
      expect(zeroYears.clearsSavingsTarget).toBe(false);
      expect(zeroYears.shortfallMonthly).toBe(500);
    });

    it('sanitizes NaN, Infinity, null, empty strings, and negative inputs cleanly', () => {
      const sanitized = calculateMortgageRateStress({
        loanBalance: Number.NaN,
        currentRatePercent: null as unknown as number,
        rateHikePercent: '' as unknown as number,
        remainingYears: Number.POSITIVE_INFINITY,
        baselineNetCashflowMonthly: Number.NEGATIVE_INFINITY,
        savingsTargetMonthly: -500
      });

      expect(sanitized.loanBalance).toBe(650000);
      expect(sanitized.currentRatePercent).toBe(6.25);
      expect(sanitized.rateHikePercent).toBe(1.0);
      expect(sanitized.remainingYears).toBe(25);
      expect(sanitized.stressedNetCashflowMonthly).toBeCloseTo(-sanitized.monthlyIncrease, 8);
      expect(sanitized.shortfallMonthly).toBeCloseTo(sanitized.monthlyIncrease, 8);

      for (const value of Object.values(sanitized)) {
        if (typeof value === 'number') {
          expect(Number.isFinite(value)).toBe(true);
        }
      }

      // Default invocation with empty/invalid object
      const emptyCall = calculateMortgageRateStress();
      expect(emptyCall.loanBalance).toBe(650000);
      expect(emptyCall.currentRatePercent).toBe(6.25);
      expect(emptyCall.rateHikePercent).toBe(1.0);
      expect(emptyCall.remainingYears).toBe(25);
    });
  });

  describe('buildMortgageStressLadder', () => {
    it('builds default 7-step ladder with strictly monotonic monthly increases and accurate savings transitions', () => {
      // With $650k @ 6.25% / 25 yrs:
      // +0.25% (~$101), +0.50% (~$203), +1.00% (~$410), +1.50% (~$622), +2.00% (~$838)
      // Set baseline buffer $2,000 and target $1,500 -> $500 headroom clears +0.25%, +0.50%, +1.00%, fails +1.50%+
      const ladder = buildMortgageStressLadder({
        loanBalance: 650000,
        currentRatePercent: 6.25,
        remainingYears: 25,
        baselineNetCashflowMonthly: 2000,
        savingsTargetMonthly: 1500
      });

      expect(ladder).toHaveLength(MORTGAGE_HIKE_STEPS.length);
      expect(ladder.map((p) => p.rateHikePercent)).toEqual([...MORTGAGE_HIKE_STEPS]);

      for (let i = 1; i < ladder.length; i += 1) {
        expect(ladder[i].stressedRatePercent).toBeGreaterThan(ladder[i - 1].stressedRatePercent);
        expect(ladder[i].monthlyIncrease).toBeGreaterThan(ladder[i - 1].monthlyIncrease);
        expect(ladder[i].stressedNetCashflowMonthly).toBeLessThan(
          ladder[i - 1].stressedNetCashflowMonthly
        );
      }

      expect(ladder.map((p) => p.clearsSavingsTarget)).toEqual([
        true,  // +0.25%
        true,  // +0.50%
        true,  // +1.00%
        false, // +1.50%
        false, // +2.00%
        false, // +2.50%
        false  // +3.00%
      ]);

      // Verify shortfall transition matches calculateMortgageRateStress at each rung
      for (const point of ladder) {
        const single = calculateMortgageRateStress({
          loanBalance: 650000,
          currentRatePercent: 6.25,
          rateHikePercent: point.rateHikePercent,
          remainingYears: 25,
          baselineNetCashflowMonthly: 2000,
          savingsTargetMonthly: 1500
        });
        expect(point.clearsSavingsTarget).toBe(single.clearsSavingsTarget);
        if (point.clearsSavingsTarget) {
          expect(single.shortfallMonthly).toBe(0);
        } else {
          expect(single.shortfallMonthly).toBeCloseTo(1500 - point.stressedNetCashflowMonthly, 8);
          expect(single.shortfallMonthly).toBeGreaterThan(0);
        }
      }
    });

    it('falls back to default steps when given empty array and supports custom step arrays', () => {
      const fallbackLadder = buildMortgageStressLadder({ loanBalance: 500000 }, []);
      expect(fallbackLadder).toHaveLength(MORTGAGE_HIKE_STEPS.length);

      const customLadder = buildMortgageStressLadder({ loanBalance: 500000 }, [0.5, 2.0]);
      expect(customLadder).toHaveLength(2);
      expect(customLadder[0].rateHikePercent).toBe(0.5);
      expect(customLadder[1].rateHikePercent).toBe(2.0);
    });
  });
});
