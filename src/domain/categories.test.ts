import { describe, it, expect } from 'vitest';
import {
  EXPENSE_CATEGORIES,
  FIXED_EXPENSE_CATEGORIES,
  isFixedExpense,
  summariseExpensesByType
} from './categories.ts';

describe('domain/categories â€” Expense Classification & Normalisation', () => {
  it('exposes frozen EXPENSE_CATEGORIES and FIXED_EXPENSE_CATEGORIES constants', () => {
    expect(Object.isFrozen(EXPENSE_CATEGORIES)).toBe(true);
    expect(Object.isFrozen(FIXED_EXPENSE_CATEGORIES)).toBe(true);
    expect(EXPENSE_CATEGORIES).toEqual([
      'Housing',
      'Living',
      'Transport',
      'Personal',
      'Insurance',
      'Debt',
      'Childcare',
      'General'
    ]);
    expect(FIXED_EXPENSE_CATEGORIES).toEqual([
      'Housing',
      'Debt',
      'Insurance',
      'Childcare'
    ]);
  });

  describe('isFixedExpense', () => {
    it('returns true for every fixed expense category', () => {
      for (const category of FIXED_EXPENSE_CATEGORIES) {
        expect(isFixedExpense({ category })).toBe(true);
      }
    });

    it('returns false for flexible categories, missing category, or nullish inputs', () => {
      for (const category of ['Living', 'Transport', 'Personal', 'General', 'Unknown']) {
        expect(isFixedExpense({ category })).toBe(false);
      }
      expect(isFixedExpense({})).toBe(false);
      expect(isFixedExpense(null)).toBe(false);
      expect(isFixedExpense(undefined)).toBe(false);
    });
  });

  describe('summariseExpensesByType', () => {
    it('returns all zeros for empty or non-array inputs', () => {
      const expectedZero = {
        totalMonthly: 0,
        fixedMonthly: 0,
        flexibleMonthly: 0,
        fixedRatio: 0,
        flexibleRatio: 0
      };

      expect(summariseExpensesByType([])).toEqual(expectedZero);
      expect(summariseExpensesByType(undefined)).toEqual(expectedZero);
      expect(summariseExpensesByType(null as never)).toEqual(expectedZero);
      expect(summariseExpensesByType('not-an-array' as never)).toEqual(expectedZero);
      expect(summariseExpensesByType({} as never)).toEqual(expectedZero);
    });

    it('normalises mixed frequencies (weekly, fortnightly, monthly, annual) and computes ratios', () => {
      const expenses = [
        { id: '1', amount: 3000, frequency: 'monthly', category: 'Housing' },      // 3000/mo (fixed)
        { id: '2', amount: 1200, frequency: 'annual', category: 'Insurance' },     // 100/mo (fixed)
        { id: '3', amount: 300, frequency: 'weekly', category: 'Living' },         // (300*52)/12 = 1300/mo (flexible)
        { id: '4', amount: 200, frequency: 'fortnightly', category: 'Transport' }  // (200*26)/12 = 433.333.../mo (flexible)
      ];

      const summary = summariseExpensesByType(expenses as never);
      const expectedFixed = 3100;
      const expectedFlexible = 1300 + (200 * 26) / 12;
      const expectedTotal = expectedFixed + expectedFlexible;

      expect(summary.fixedMonthly).toBeCloseTo(expectedFixed, 6);
      expect(summary.flexibleMonthly).toBeCloseTo(expectedFlexible, 6);
      expect(summary.totalMonthly).toBeCloseTo(expectedTotal, 6);
      expect(summary.fixedRatio + summary.flexibleRatio).toBe(100);
      expect(summary.fixedRatio).toBe(Math.round((expectedFixed / expectedTotal) * 100));
    });

    it('clamps negative amounts and guards NaN, Infinity, and null entries safely to $0', () => {
      const expenses = [
        null,
        undefined,
        { id: '1', amount: -500, frequency: 'monthly', category: 'Housing' },
        { id: '2', amount: Number.NaN, frequency: 'weekly', category: 'Debt' },
        { id: '3', amount: 'not-a-number', frequency: 'annual', category: 'Living' },
        { id: '4', amount: Infinity, frequency: 'monthly', category: 'Childcare' },
        { id: '5', amount: -Infinity, frequency: 'monthly', category: 'Personal' },
        { id: '6', amount: 600, frequency: 'monthly', category: 'Debt' }
      ];

      const summary = summariseExpensesByType(expenses as never);
      expect(summary.totalMonthly).toBe(600);
      expect(summary.fixedMonthly).toBe(600);
      expect(summary.flexibleMonthly).toBe(0);
      expect(summary.fixedRatio).toBe(100);
      expect(summary.flexibleRatio).toBe(0);
      expect(Number.isFinite(summary.totalMonthly)).toBe(true);
    });
  });
});
