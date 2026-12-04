import { describe, it, expect } from 'vitest';
import {
  annualiseAmount,
  deannualiseToMonthly,
  calculateTaxAndLevy,
  calculateHecsHelpRepayment,
  calculatePartnerPosition,
  calculateHousehold
} from './calculator.ts';

describe('Calculator â€” Mathematical & Financial Unit Tests', () => {
  describe('Frequency Conversion & Normalisation', () => {
    it('annualises weekly amounts correctly (x52)', () => {
      expect(annualiseAmount(100, 'weekly')).toBe(5200);
    });

    it('annualises fortnightly amounts correctly (x26)', () => {
      expect(annualiseAmount(250, 'fortnightly')).toBe(6500);
    });

    it('annualises monthly amounts correctly (x12)', () => {
      expect(annualiseAmount(1000, 'monthly')).toBe(12000);
    });

    it('handles negative or invalid frequencies gracefully', () => {
      expect(annualiseAmount('invalid', 'monthly')).toBe(0);
      expect(annualiseAmount(500, 'unknown')).toBe(500);
    });

    it('deannualises to monthly accurately (/12)', () => {
      expect(deannualiseToMonthly(120000)).toBe(10000);
      expect(deannualiseToMonthly(0)).toBe(0);
    });
  });

  describe('ATO Stage 3 Tax & Medicare Levy Math', () => {
    it('returns 0 tax for $0 income', () => {
      const tax = calculateTaxAndLevy(0);
      expect(tax.incomeTax).toBe(0);
      expect(tax.medicareLevy).toBe(0);
      expect(tax.totalTaxAndLevy).toBe(0);
      expect(tax.effectiveTaxRate).toBe(0);
    });

    it('applies 0% tax under Tax-Free Threshold ($18,200)', () => {
      const tax = calculateTaxAndLevy(18200);
      expect(tax.incomeTax).toBe(0);
      expect(tax.medicareLevy).toBe(18200 * 0.02);
    });

    it('calculates Stage 3 Bracket 2 ($18,201 to $45,000 at 16%)', () => {
      const income = 45000;
      const expectedIncomeTax = (45000 - 18200) * 0.16; // $4,288
      const expectedMedicare = 45000 * 0.02; // $900
      const tax = calculateTaxAndLevy(income);

      expect(tax.incomeTax).toBeCloseTo(expectedIncomeTax, 2);
      expect(tax.medicareLevy).toBeCloseTo(expectedMedicare, 2);
      expect(tax.totalTaxAndLevy).toBeCloseTo(expectedIncomeTax + expectedMedicare, 2);
    });

    it('calculates Stage 3 Bracket 3 ($45,001 to $135,000 at 30%)', () => {
      const income = 100000;
      const baseTax = 4288;
      const excessTax = (100000 - 45000) * 0.30;
      const expectedTax = baseTax + excessTax; // $20,788
      const expectedMedicare = 100000 * 0.02; // $2,000

      const tax = calculateTaxAndLevy(income);
      expect(tax.incomeTax).toBeCloseTo(expectedTax, 2);
      expect(tax.medicareLevy).toBeCloseTo(expectedMedicare, 2);
    });

    it('calculates Stage 3 Top Bracket ($190,000+ at 45%)', () => {
      const income = 200000;
      const baseTax = 51638;
      const excessTax = (200000 - 190000) * 0.45;
      const expectedTax = baseTax + excessTax;

      const tax = calculateTaxAndLevy(income);
      expect(tax.incomeTax).toBeCloseTo(expectedTax, 2);
    });
  });

  describe('HECS / HELP Compulsory Repayments', () => {
    it('returns $0 for income below minimum repayment threshold', () => {
      const hecs = calculateHecsHelpRepayment(40000);
      expect(hecs.repaymentAnnual).toBe(0);
      expect(hecs.ratePercent).toBe(0);
    });

    it('applies statutory percentage when over threshold', () => {
      const income = 100000;
      const hecs = calculateHecsHelpRepayment(income);
      expect(hecs.repaymentAnnual).toBeGreaterThan(0);
      expect(hecs.ratePercent).toBeGreaterThan(0);
    });
  });

  describe('Partner & Household Math Safety', () => {
    it('handles $0 partner position without dividing by zero', () => {
      const partner = {
        id: 'p1',
        name: 'Alex',
        salary: 0,
        salaryFrequency: 'annual'
      };

      const result = calculatePartnerPosition(partner)!;
      expect(result).not.toBeNull();
      expect(result.spendableIncomeAnnual).toBe(0);
      expect(result.spendableIncomeMonthly).toBe(0);
      expect(Number.isFinite(result.spendableIncomeMonthly)).toBe(true);
    });

    it('calculates household net cashflow and deltas accurately', () => {
      const state = {
        partners: [
          { id: 'p1', name: 'Alex', salary: 120000, salaryFrequency: 'annual' },
          { id: 'p2', name: 'Sam', salary: 90000, salaryFrequency: 'annual' }
        ],
        expenses: [
          { id: 'exp_1', amount: 3000, frequency: 'monthly', assignedTo: 'shared' }
        ],
        savingsTargetMonthly: 1000
      };

      const household = calculateHousehold(state);
      expect(household.baseline.combinedUsableMonthly).toBeGreaterThan(0);
      expect(household.baseline.totalExpensesMonthly).toBe(3000);
      expect(household.baseline.netAfterSavingsMonthly).toBe(
        household.baseline.netCashflowMonthly - 1000
      );
    });

    it('correctly reduces taxable income when Salary Sacrifice is present', () => {
      const partnerNoSacrifice = calculatePartnerPosition({
        id: 'p1',
        salary: 100000,
        salarySacrificeAmount: 0
      })!;

      const partnerWithSacrifice = calculatePartnerPosition({
        id: 'p1',
        salary: 100000,
        salarySacrificeAmount: 500,
        salarySacrificeFrequency: 'monthly' // $6,000 / yr
      })!;

      expect(partnerWithSacrifice.taxableIncomeAnnual).toBe(94000);
      expect(partnerWithSacrifice.totalTaxAnnual).toBeLessThan(partnerNoSacrifice.totalTaxAnnual);
    });

    it('clamps negative salary, salary sacrifice, and tax deductions safely to $0', () => {
      const res = calculatePartnerPosition({
        id: 'p1',
        salary: -50000,
        salarySacrificeAmount: -200,
        taxDeductionsAnnual: -1000
      })!;

      expect(res.primarySalaryAnnual).toBe(0);
      expect(res.salarySacrificeAnnual).toBe(0);
      expect(res.taxDeductionsAnnual).toBe(0);
      expect(res.spendableIncomeMonthly).toBe(0);
    });

    it('gives numeric $0 salaryOverride precedence over salaryPercentOverride', () => {
      const res = calculatePartnerPosition(
        { id: 'p1', salary: 120000, salaryFrequency: 'annual', extraIncomes: [] },
        0,
        50
      )!;

      expect(res.primarySalaryAnnual).toBe(0);
      expect(res.spendableIncomeMonthly).toBe(0);
      expect(res.totalTaxAnnual).toBe(0);
      expect(res.superMonthly).toBe(0);
    });
  });

  describe('Zero-Income, Zero-Expense & Multi-Scenario Isolation Edge Cases', () => {
    it('computes exact $0 cashflow across baseline and scenario when income and expenses are $0', () => {
      const state = {
        partners: [
          { id: 'p1', name: 'Alex', salary: 0, salaryFrequency: 'annual', extraIncomes: [] },
          { id: 'p2', name: 'Sam', salary: 0, salaryFrequency: 'annual', extraIncomes: [] }
        ],
        expenses: [],
        savingsTargetMonthly: 0,
        scenarioMode: true,
        activeScenarioId: 'scen-zero',
        scenarios: [
          {
            id: 'scen-zero',
            name: 'Zero Everything',
            incomeOverrides: {
              p1: { salary: null, salaryPercent: 0 },
              p2: { salary: null, salaryPercent: 0 }
            },
            expensesOverride: [],
            savingsTargetMonthly: 0
          }
        ]
      };

      const res = calculateHousehold(state);
      expect(res.baseline.combinedUsableMonthly).toBe(0);
      expect(res.baseline.totalExpensesMonthly).toBe(0);
      expect(res.baseline.netCashflowMonthly).toBe(0);
      expect(res.baseline.totalSuperMonthly).toBe(0);

      expect(res.scenario!.combinedUsableMonthly).toBe(0);
      expect(res.scenario!.totalExpensesMonthly).toBe(0);
      expect(res.scenario!.netCashflowMonthly).toBe(0);
      expect(res.scenario!.netAfterSavingsMonthly).toBe(0);
      expect(res.scenario!.totalSuperMonthly).toBe(0);
      expect(res.deltas!.netCashflowMonthly).toBe(0);
    });

    it('handles $0 scenario net cashflow when usable monthly income matches expenses exactly', () => {
      // With $18,000/yr gross and 0 super/HECS, only 2% Medicare levy ($360/yr) applies:
      // spendable = $17,640/yr = $1,470/mo. Matching $1,470/mo expense yields exact $0 cashflow.
      const state = {
        partners: [
          { id: 'p1', name: 'Alex', salary: 18000, salaryFrequency: 'annual', extraIncomes: [] },
          { id: 'p2', name: 'Sam', salary: 0, salaryFrequency: 'annual', extraIncomes: [] }
        ],
        expenses: [
          { id: 'x1', label: 'Living', amount: 1470, frequency: 'monthly', assignedTo: 'shared' }
        ],
        savingsTargetMonthly: 500,
        scenarioMode: true,
        activeScenarioId: 'scen-breakeven',
        scenarios: [
          {
            id: 'scen-breakeven',
            name: 'Exact Breakeven',
            incomeOverrides: {
              p1: { salary: null, salaryPercent: 100 },
              p2: { salary: null, salaryPercent: 0 }
            },
            expensesOverride: [
              { id: 'x1', label: 'Living', amount: 1470, frequency: 'monthly', assignedTo: 'shared' }
            ],
            savingsTargetMonthly: 0
          }
        ]
      };

      const res = calculateHousehold(state);
      expect(res.scenario!.combinedUsableMonthly).toBe(1470);
      expect(res.scenario!.totalExpensesMonthly).toBe(1470);
      expect(res.scenario!.netCashflowMonthly).toBe(0);
      expect(res.scenario!.netAfterSavingsMonthly).toBe(0);
    });

    it('treats empty expensesOverride array as 0 expenses without falling back to baseline expenses', () => {
      const state = {
        partners: [
          { id: 'p1', name: 'Alex', salary: 100000, salaryFrequency: 'annual' },
          { id: 'p2', name: 'Sam', salary: 0, salaryFrequency: 'annual' }
        ],
        expenses: [
          { id: 'x1', label: 'Rent', amount: 3000, frequency: 'monthly', assignedTo: 'shared' }
        ],
        savingsTargetMonthly: 1000,
        scenarioMode: true,
        activeScenarioId: 'scen-no-exp',
        scenarios: [
          {
            id: 'scen-no-exp',
            name: 'No Expenses',
            incomeOverrides: { p1: { salary: null, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 100 } },
            expensesOverride: [],
            savingsTargetMonthly: 1000
          }
        ]
      };

      const res = calculateHousehold(state);
      expect(res.baseline.totalExpensesMonthly).toBe(3000);
      expect(res.scenario!.totalExpensesMonthly).toBe(0);
      expect(res.deltas!.totalExpensesMonthly).toBe(-3000);
      expect(res.deltas!.netCashflowMonthly).toBe(3000);
    });

    it('isolates multiple saved scenario snapshots and switching activeScenarioId preserves baseline and peers', () => {
      const baseExpenses = [
        { id: 'x1', label: 'Rent', amount: 3000, frequency: 'monthly', assignedTo: 'shared' }
      ];
      const baseState = {
        partners: [
          { id: 'p1', name: 'Alex', salary: 120000, salaryFrequency: 'annual', extraIncomes: [] },
          { id: 'p2', name: 'Sam', salary: 85000, salaryFrequency: 'annual', extraIncomes: [] }
        ],
        expenses: baseExpenses,
        savingsTargetMonthly: 1500,
        scenarioMode: true,
        activeScenarioId: 'scen-1',
        scenarios: [
          {
            id: 'scen-1',
            name: 'Parental Leave',
            incomeOverrides: { p1: { salary: null, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 50 } },
            expensesOverride: null,
            savingsTargetMonthly: 1500
          },
          {
            id: 'scen-2',
            name: 'Mortgage Hike',
            incomeOverrides: { p1: { salary: null, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 100 } },
            expensesOverride: [
              { id: 'x1', label: 'Rent Hike', amount: 4200, frequency: 'monthly', assignedTo: 'shared' }
            ],
            savingsTargetMonthly: 2000
          },
          {
            id: 'scen-3',
            name: 'Zero Income',
            incomeOverrides: { p1: { salary: 0, salaryPercent: 100 }, p2: { salary: 0, salaryPercent: 100 } },
            expensesOverride: null,
            savingsTargetMonthly: 500
          }
        ]
      };

      const res1 = calculateHousehold(baseState);
      const res2 = calculateHousehold({ ...baseState, activeScenarioId: 'scen-2' });
      const res3 = calculateHousehold({ ...baseState, activeScenarioId: 'scen-3' });

      expect(res1.baseline).toEqual(res2.baseline);
      expect(res1.baseline).toEqual(res3.baseline);

      expect(res1.multiScenarios).toHaveLength(3);
      expect(res1.scenario!.id).toBe('scen-1');
      expect(res1.scenario!.totalExpensesMonthly).toBe(3000);
      expect(res1.scenario!.p2!.primarySalaryAnnual).toBe(42500);

      expect(res2.scenario!.id).toBe('scen-2');
      expect(res2.scenario!.totalExpensesMonthly).toBe(4200);
      expect(res2.scenario!.savingsTargetMonthly).toBe(2000);
      expect(res2.deltas!.totalExpensesMonthly).toBe(1200);

      expect(res3.scenario!.id).toBe('scen-3');
      expect(res3.scenario!.combinedUsableMonthly).toBe(0);
      expect(res3.scenario!.netCashflowMonthly).toBe(-3000);

      // Verify multiScenarios snapshot entries stayed completely isolated across runs
      expect(res3.multiScenarios[0].result).toEqual(res1.scenario);
      expect(res3.multiScenarios[1].result).toEqual(res2.scenario);
      expect(baseExpenses[0].amount).toBe(3000);
    });
  });
});
