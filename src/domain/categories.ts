import { annualiseAmount, deannualiseToMonthly } from './calculator.ts';
import type { Expense, ExpenseCategory, ExpenseTypeSummary } from './types.ts';

export const EXPENSE_CATEGORIES: readonly ExpenseCategory[] = Object.freeze([
  'Housing',
  'Living',
  'Transport',
  'Personal',
  'Insurance',
  'Debt',
  'Childcare',
  'General'
]);

export const FIXED_EXPENSE_CATEGORIES: readonly ExpenseCategory[] = Object.freeze([
  'Housing',
  'Debt',
  'Insurance',
  'Childcare'
]);

/**
 * Returns true if an expense belongs to a fixed/committed household category.
 */
export function isFixedExpense(expense: Partial<Expense> | null | undefined): boolean {
  const category = (expense?.category || 'General') as ExpenseCategory;
  return FIXED_EXPENSE_CATEGORIES.includes(category);
}

/**
 * Normalises all expenses to monthly figures and computes fixed vs flexible breakdown.
 */
export function summariseExpensesByType(
  expenses: Array<Partial<Expense> | null | undefined> = []
): ExpenseTypeSummary {
  const list = Array.isArray(expenses) ? expenses : [];
  let totalMonthly = 0;
  let fixedMonthly = 0;

  for (const exp of list) {
    const rawMonthly = deannualiseToMonthly(annualiseAmount(exp?.amount, exp?.frequency));
    const monthly = Number.isFinite(rawMonthly) ? Math.max(0, rawMonthly) : 0;
    totalMonthly += monthly;
    if (isFixedExpense(exp)) {
      fixedMonthly += monthly;
    }
  }

  const flexibleMonthly = Math.max(0, totalMonthly - fixedMonthly);
  const fixedRatio =
    totalMonthly > 0 ? Math.min(100, Math.round((fixedMonthly / totalMonthly) * 100)) : 0;
  const flexibleRatio = totalMonthly > 0 ? Math.max(0, 100 - fixedRatio) : 0;

  return {
    totalMonthly,
    fixedMonthly,
    flexibleMonthly,
    fixedRatio,
    flexibleRatio
  };
}
