import { describe, it, expect } from 'vitest';
import {
  derivePartnerInitials,
  buildCalmSummaryText,
  buildOnboardingPreview
} from './onboarding.ts';
import { cloneDefaultAppState } from '../state/schema.ts';
import { calculateHousehold } from './calculator.ts';

describe('domain/onboarding — 60-Second Onboarding & Calm Summary', () => {
  describe('derivePartnerInitials', () => {
    it('derives 2-letter uppercase initials for single-word, multi-word, and hyphenated names', () => {
      expect(derivePartnerInitials('Alex')).toBe('AL');
      expect(derivePartnerInitials('sam')).toBe('SA');
      expect(derivePartnerInitials('Mary Jane')).toBe('MJ');
      expect(derivePartnerInitials('Anne-Marie')).toBe('AM');
      expect(derivePartnerInitials('Jean-Luc Picard')).toBe('JL');
    });

    it('handles single-character names and strips punctuation/whitespace', () => {
      expect(derivePartnerInitials('J')).toBe('J');
      expect(derivePartnerInitials('  @Maya!  ')).toBe('MA');
      expect(derivePartnerInitials('  Liam   O’Connor  ')).toBe('LO');
    });

    it('falls back cleanly when name is blank, symbols-only, or nullish', () => {
      expect(derivePartnerInitials('')).toBe('P1');
      expect(derivePartnerInitials('   ')).toBe('P1');
      expect(derivePartnerInitials('!!!---', 'P2')).toBe('P2');
      expect(derivePartnerInitials(null as unknown as string, 'P2')).toBe('P2');
      expect(derivePartnerInitials(undefined as unknown as string)).toBe('P1');
    });
  });

  describe('buildCalmSummaryText', () => {
    it('describes funded goal with guilt-free cash when surplus exceeds target', () => {
      const text = buildCalmSummaryText({
        netCashflowMonthly: 2450,
        savingsTargetMonthly: 1500,
        freeAfterSavings: 950,
        expenseCount: 6
      });
      expect(text).toContain('All outgoings covered');
      expect(text).toContain('$1,500');
      expect(text).toContain('$950/mo left guilt-free');
    });

    it('describes exact target match cleanly when freeAfterSavings is 0', () => {
      const text = buildCalmSummaryText({
        netCashflowMonthly: 1500,
        savingsTargetMonthly: 1500,
        freeAfterSavings: 0,
        expenseCount: 4
      });
      expect(text).toBe('All outgoings covered and your $1,500/mo savings goal is fully funded.');
    });

    it('describes partial shortfall when surplus is positive but below savings target', () => {
      const text = buildCalmSummaryText({
        netCashflowMonthly: 900,
        savingsTargetMonthly: 1500,
        freeAfterSavings: 0,
        expenseCount: 5
      });
      expect(text).toContain('$900/mo left');
      expect(text).toContain('$600/mo shy');
      expect(text).toContain('$1,500 savings goal');
    });

    it('describes unallocated surplus when savings target is zero', () => {
      const text = buildCalmSummaryText({
        netCashflowMonthly: 2100,
        savingsTargetMonthly: 0,
        freeAfterSavings: 2100,
        expenseCount: 3
      });
      expect(text).toBe(
        'Every regular outgoing is covered, leaving $2,100/mo completely unallocated.'
      );
    });

    it('describes deficit with singular vs plural expense count grammar', () => {
      const singular = buildCalmSummaryText({
        netCashflowMonthly: -420,
        savingsTargetMonthly: 1000,
        freeAfterSavings: 0,
        expenseCount: 1
      });
      expect(singular).toContain('Your regular outgoing currently exceed take-home pay by $420/mo.');

      const plural = buildCalmSummaryText({
        netCashflowMonthly: -420,
        savingsTargetMonthly: 1000,
        freeAfterSavings: 0,
        expenseCount: 6
      });
      expect(plural).toContain('Your regular outgoings currently exceed take-home pay by $420/mo.');
    });

    it('guards against NaN and Infinity without leaking invalid tokens', () => {
      const text = buildCalmSummaryText({
        netCashflowMonthly: Number.NaN,
        savingsTargetMonthly: Infinity,
        freeAfterSavings: -Infinity,
        expenseCount: 2
      });
      expect(text).not.toMatch(/NaN|Infinity|undefined/);
      expect(text).toContain('$0/mo');
    });
  });

  describe('buildOnboardingPreview', () => {
    it('computes live ATO preview for custom partner names, salaries, and savings target', () => {
      const base = cloneDefaultAppState();
      const preview = buildOnboardingPreview(base, {
        partner1Name: 'Maya Chen',
        partner2Name: 'Liam',
        partner1Salary: 145000,
        partner2Salary: 105000,
        savingsTargetMonthly: 2000
      });

      expect(preview.partners[0].name).toBe('Maya Chen');
      expect(preview.partners[0].initials).toBe('MC');
      expect(preview.partners[0].salary).toBe(145000);
      expect(preview.partners[0].salaryFrequency).toBe('annual');

      expect(preview.partners[1].name).toBe('Liam');
      expect(preview.partners[1].initials).toBe('LI');
      expect(preview.partners[1].salary).toBe(105000);
      expect(preview.partners[1].salaryFrequency).toBe('annual');

      expect(preview.savingsTargetMonthly).toBe(2000);

      // Verify against direct ATO calculation
      const directCalc = calculateHousehold({
        ...base,
        partners: preview.partners,
        savingsTargetMonthly: 2000,
        scenarioMode: false
      });
      expect(preview.combinedUsableMonthly).toBeCloseTo(
        directCalc.baseline.combinedUsableMonthly,
        2
      );
      expect(preview.totalSuperMonthly).toBeCloseTo(directCalc.baseline.totalSuperMonthly, 2);
      expect(preview.monthlySurplus).toBeCloseTo(directCalc.baseline.netCashflowMonthly, 2);
      expect(preview.freeAfterSavings).toBeCloseTo(
        Math.max(0, directCalc.baseline.netCashflowMonthly - 2000),
        2
      );
      expect(preview.targetPct).toBeGreaterThanOrEqual(0);
      expect(preview.targetPct).toBeLessThanOrEqual(100);
      expect(preview.summaryText).not.toMatch(/NaN|Infinity|undefined/);
    });

    it('falls back to existing partner names when draft names are blank or whitespace', () => {
      const base = cloneDefaultAppState();
      const preview = buildOnboardingPreview(base, {
        partner1Name: '   ',
        partner2Name: '',
        partner1Salary: 120000,
        partner2Salary: 85000,
        savingsTargetMonthly: 1500
      });

      expect(preview.partners[0].name).toBe('Alex');
      expect(preview.partners[0].initials).toBe('AL');
      expect(preview.partners[1].name).toBe('Sam');
      expect(preview.partners[1].initials).toBe('SA');
    });

    it('clamps negative values to 0 and falls back on NaN/Infinity inputs', () => {
      const base = cloneDefaultAppState();
      const preview = buildOnboardingPreview(base, {
        partner1Name: 'Alex',
        partner2Name: 'Sam',
        partner1Salary: -50000,
        partner2Salary: Number.NaN,
        savingsTargetMonthly: Infinity
      });

      expect(preview.partners[0].salary).toBe(0);
      expect(preview.partners[1].salary).toBe(base.partners[1].salary);
      expect(preview.savingsTargetMonthly).toBe(base.savingsTargetMonthly);
      expect(Number.isFinite(preview.combinedUsableMonthly)).toBe(true);
      expect(Number.isFinite(preview.monthlySurplus)).toBe(true);
      expect(preview.summaryText).not.toMatch(/NaN|Infinity|undefined/);
    });

    it('handles zero savings target and household deficit edge cases cleanly', () => {
      const base = cloneDefaultAppState();
      const zeroTargetPreview = buildOnboardingPreview(base, {
        partner1Name: 'Alex',
        partner2Name: 'Sam',
        partner1Salary: 150000,
        partner2Salary: 110000,
        savingsTargetMonthly: 0
      });
      expect(zeroTargetPreview.targetPct).toBe(100);
      expect(zeroTargetPreview.summaryText).toContain('completely unallocated');

      const deficitPreview = buildOnboardingPreview(base, {
        partner1Name: 'Alex',
        partner2Name: 'Sam',
        partner1Salary: 20000,
        partner2Salary: 15000,
        savingsTargetMonthly: 1000
      });
      expect(deficitPreview.monthlySurplus).toBeLessThan(0);
      expect(deficitPreview.freeAfterSavings).toBe(0);
      expect(deficitPreview.targetPct).toBe(0);
      expect(deficitPreview.summaryText).toContain('exceed take-home pay');
    });
  });
});
