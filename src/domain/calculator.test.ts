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

  describe('ATO FY 2026-27 Tax & Medicare Levy Math', () => {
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

    it('calculates FY 2026-27 Bracket 2 ($18,201 to $45,000 at 15%)', () => {
      const income = 45000;
      const expectedIncomeTax = (45000 - 18200) * 0.15; // $4,020
      const expectedMedicare = 45000 * 0.02; // $900
      const tax = calculateTaxAndLevy(income);

      expect(tax.incomeTax).toBeCloseTo(expectedIncomeTax, 2);
      expect(tax.medicareLevy).toBeCloseTo(expectedMedicare, 2);
      expect(tax.totalTaxAndLevy).toBeCloseTo(expectedIncomeTax + expectedMedicare, 2);
    });

    it('calculates FY 2026-27 Bracket 3 ($45,001 to $135,000 at 30%)', () => {
      const income = 100000;
      const baseTax = 4020;
      const excessTax = (100000 - 45000) * 0.30;
      const expectedTax = baseTax + excessTax; // $20,520
      const expectedMedicare = 100000 * 0.02; // $2,000

      const tax = calculateTaxAndLevy(income);
      expect(tax.incomeTax).toBeCloseTo(expectedTax, 2);
      expect(tax.medicareLevy).toBeCloseTo(expectedMedicare, 2);
    });

    it('calculates FY 2026-27 Top Bracket ($190,000+ at 45%)', () => {
      const income = 200000;
      const baseTax = 51370;
      const excessTax = (200000 - 190000) * 0.45;
      const expectedTax = baseTax + excessTax;

      const tax = calculateTaxAndLevy(income);
      expect(tax.incomeTax).toBeCloseTo(expectedTax, 2);
    });

    it('calculates exact FY 2026-27 tax and Medicare levy across every bracket boundary', () => {
      const boundaries = [
        { income: 18200, expectedIncomeTax: 0 },
        { income: 18201, expectedIncomeTax: 0.15 },
        { income: 45000, expectedIncomeTax: 4020 },
        { income: 45001, expectedIncomeTax: 4020.30 },
        { income: 135000, expectedIncomeTax: 31020 },
        { income: 135001, expectedIncomeTax: 31020.37 },
        { income: 190000, expectedIncomeTax: 51370 },
        { income: 190001, expectedIncomeTax: 51370.45 }
      ];

      for (const { income, expectedIncomeTax } of boundaries) {
        const expectedMedicare = income * 0.02;
        const expectedTotal = expectedIncomeTax + expectedMedicare;
        const expectedEffective = (expectedTotal / income) * 100;

        const tax = calculateTaxAndLevy(income);
        expect(tax.incomeTax).toBeCloseTo(expectedIncomeTax, 4);
        expect(tax.medicareLevy).toBeCloseTo(expectedMedicare, 4);
        expect(tax.totalTaxAndLevy).toBeCloseTo(expectedTotal, 4);
        expect(tax.effectiveTaxRate).toBeCloseTo(expectedEffective, 6);
      }
    });

    it('guards negative, NaN, null/undefined, and string inputs on calculateTaxAndLevy', () => {
      const zeroExpectation = {
        incomeTax: 0,
        medicareLevy: 0,
        totalTaxAndLevy: 0,
        effectiveTaxRate: 0
      };

      for (const invalid of [-1, -50000, '-10000', Number.NaN, 'invalid', '', '   ', null, undefined]) {
        expect(calculateTaxAndLevy(invalid)).toEqual(zeroExpectation);
      }

      const strBracket2 = calculateTaxAndLevy('18201');
      expect(strBracket2.incomeTax).toBeCloseTo(0.15, 4);
      expect(strBracket2.medicareLevy).toBeCloseTo(364.02, 4);

      const strTopBracket = calculateTaxAndLevy('190001');
      expect(strTopBracket.incomeTax).toBeCloseTo(51370.45, 4);
      expect(strTopBracket.medicareLevy).toBeCloseTo(3800.02, 4);
    });
  });

  describe('HECS / HELP Compulsory Repayments (FY 2026-27 Marginal System)', () => {
    it('returns $0 for income at or below minimum repayment threshold ($69,528)', () => {
      const below = calculateHecsHelpRepayment(65000);
      expect(below.repaymentAnnual).toBe(0);
      expect(below.ratePercent).toBe(0);
      expect(below.marginalRatePercent).toBe(0);

      const atMax = calculateHecsHelpRepayment(69528);
      expect(atMax.repaymentAnnual).toBe(0);
      expect(atMax.ratePercent).toBe(0);
      expect(atMax.marginalRatePercent).toBe(0);
    });

    it('calculates FY 2026-27 marginal repayments across all bands and boundaries accurately', () => {
      const cases = [
        { income: 0, repaymentAnnual: 0, marginalRatePercent: 0 },
        { income: 69528, repaymentAnnual: 0, marginalRatePercent: 0 },
        { income: 69529, repaymentAnnual: (69529 - 69528) * 0.15, marginalRatePercent: 15 },
        { income: 85000, repaymentAnnual: (85000 - 69528) * 0.15, marginalRatePercent: 15 },
        { income: 129717, repaymentAnnual: (129717 - 69528) * 0.15, marginalRatePercent: 15 },
        { income: 129718, repaymentAnnual: 9028 + (129718 - 129717) * 0.17, marginalRatePercent: 17 },
        { income: 150000, repaymentAnnual: 9028 + (150000 - 129717) * 0.17, marginalRatePercent: 17 },
        { income: 186050, repaymentAnnual: 9028 + (186050 - 129717) * 0.17, marginalRatePercent: 17 },
        { income: 186051, repaymentAnnual: 186051 * 0.10, marginalRatePercent: 10 },
        { income: 250000, repaymentAnnual: 250000 * 0.10, marginalRatePercent: 10 }
      ];

      for (const { income, repaymentAnnual, marginalRatePercent } of cases) {
        const expectedRatePercent = income > 0 ? (repaymentAnnual / income) * 100 : 0;
        const result = calculateHecsHelpRepayment(income);

        expect(result.repaymentAnnual).toBeCloseTo(repaymentAnnual, 4);
        expect(result.ratePercent).toBeCloseTo(expectedRatePercent, 6);
        expect(result.marginalRatePercent).toBe(marginalRatePercent);
      }
    });

    it('guards negative, NaN, null/undefined, and string inputs on calculateHecsHelpRepayment', () => {
      const zeroExpectation = {
        repaymentAnnual: 0,
        ratePercent: 0,
        marginalRatePercent: 0
      };

      for (const invalid of [-1, -100000, '-85000', Number.NaN, 'invalid', '', '   ', null, undefined]) {
        expect(calculateHecsHelpRepayment(invalid)).toEqual(zeroExpectation);
      }

      expect(calculateHecsHelpRepayment('69528')).toEqual(zeroExpectation);

      const strBand1 = calculateHecsHelpRepayment('69529');
      expect(strBand1.repaymentAnnual).toBeCloseTo(0.15, 4);
      expect(strBand1.ratePercent).toBeCloseTo((0.15 / 69529) * 100, 6);
      expect(strBand1.marginalRatePercent).toBe(15);

      const strBand2 = calculateHecsHelpRepayment('129718');
      expect(strBand2.repaymentAnnual).toBeCloseTo(9028.17, 4);
      expect(strBand2.marginalRatePercent).toBe(17);

      const strTopBand = calculateHecsHelpRepayment('186051');
      expect(strTopBand.repaymentAnnual).toBeCloseTo(18605.10, 4);
      expect(strTopBand.ratePercent).toBeCloseTo(10, 6);
      expect(strTopBand.marginalRatePercent).toBe(10);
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

    it('lowers HECS repayment income via taxDeductionsAnnual while adding back salarySacrificeAmount', () => {
      const noSacrificeWithDeductions = calculatePartnerPosition({
        id: 'p1',
        salary: 100000,
        hasHecsHelpDebt: true,
        taxDeductionsAnnual: 5000,
        salarySacrificeAmount: 0,
        salarySacrificeFrequency: 'monthly'
      })!;

      const withSacrificeAndDeductions = calculatePartnerPosition({
        id: 'p1',
        salary: 100000,
        hasHecsHelpDebt: true,
        taxDeductionsAnnual: 5000,
        salarySacrificeAmount: 1000,
        salarySacrificeFrequency: 'monthly' // $12,000 / yr
      })!;

      // Tax deductions reduce both taxable income and HECS repayment income ($100k - $5k = $95k)
      // Salary sacrifice reduces taxable income ($100k - $5k - $12k = $83k) but NOT HECS repayment income ($95k)
      const expectedRepaymentAnnual = (95000 - 69528) * 0.15; // $3,820.80
      const expectedRatePercent = (expectedRepaymentAnnual / 95000) * 100;

      expect(noSacrificeWithDeductions.taxableIncomeAnnual).toBe(95000);
      expect(noSacrificeWithDeductions.hecsRepaymentAnnual).toBeCloseTo(expectedRepaymentAnnual, 4);

      expect(withSacrificeAndDeductions.taxableIncomeAnnual).toBe(83000);
      expect(withSacrificeAndDeductions.salarySacrificeAnnual).toBe(12000);
      expect(withSacrificeAndDeductions.totalTaxAnnual).toBeLessThan(
        noSacrificeWithDeductions.totalTaxAnnual
      );
      expect(withSacrificeAndDeductions.hecsRepaymentAnnual).toBeCloseTo(expectedRepaymentAnnual, 4);
      expect(withSacrificeAndDeductions.hecsRepaymentMonthly).toBeCloseTo(
        expectedRepaymentAnnual / 12,
        4
      );
      expect(withSacrificeAndDeductions.hecsRatePercent).toBeCloseTo(expectedRatePercent, 6);
    });

    it('still assesses HECS repayment when salary sacrifice drops taxable income below $69,528', () => {
      const partner = calculatePartnerPosition({
        id: 'p1',
        salary: 75000,
        hasHecsHelpDebt: true,
        taxDeductionsAnnual: 0,
        salarySacrificeAmount: 1000,
        salarySacrificeFrequency: 'monthly' // $12,000 / yr -> taxable = $63,000, repayment income = $75,000
      })!;

      expect(partner.taxableIncomeAnnual).toBe(63000);
      expect(partner.hecsRepaymentAnnual).toBeCloseTo((75000 - 69528) * 0.15, 4);
      expect(partner.hecsRatePercent).toBeCloseTo((((75000 - 69528) * 0.15) / 75000) * 100, 6);
    });

    it('eliminates HECS repayment when work tax deductions drop repayment income to or below $69,528', () => {
      const partner = calculatePartnerPosition({
        id: 'p1',
        salary: 72000,
        hasHecsHelpDebt: true,
        taxDeductionsAnnual: 3000,
        salarySacrificeAmount: 500,
        salarySacrificeFrequency: 'monthly' // $6,000 / yr -> taxable = $63,000, repayment income = $69,000
      })!;

      expect(partner.taxableIncomeAnnual).toBe(63000);
      expect(partner.hecsRepaymentAnnual).toBe(0);
      expect(partner.hecsRepaymentMonthly).toBe(0);
      expect(partner.hecsRatePercent).toBe(0);
    });

    it('handles deductions + salary sacrifice exceeding gross income and disabled HECS cleanly', () => {
      const clamped = calculatePartnerPosition({
        id: 'p1',
        salary: 50000,
        hasHecsHelpDebt: true,
        taxDeductionsAnnual: 40000,
        salarySacrificeAmount: 20000,
        salarySacrificeFrequency: 'annual'
      })!;

      expect(clamped.taxableIncomeAnnual).toBe(0);
      expect(clamped.totalTaxAnnual).toBe(0);
      expect(clamped.hecsRepaymentAnnual).toBe(0);
      expect(clamped.spendableIncomeAnnual).toBe(30000);

      const noHecs = calculatePartnerPosition({
        id: 'p2',
        salary: 250000,
        hasHecsHelpDebt: false,
        taxDeductionsAnnual: 0,
        salarySacrificeAmount: 0
      })!;

      expect(noHecs.hasHecsHelpDebt).toBe(false);
      expect(noHecs.hecsRepaymentAnnual).toBe(0);
      expect(noHecs.hecsRepaymentMonthly).toBe(0);
      expect(noHecs.hecsRatePercent).toBe(0);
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

  describe('Infinity & -Infinity Guard Resilience', () => {
    it('guards Infinity and -Infinity inputs on annualiseAmount and deannualiseToMonthly', () => {
      for (const freq of ['weekly', 'fortnightly', 'monthly', 'annual']) {
        expect(annualiseAmount(Infinity, freq)).toBe(0);
        expect(annualiseAmount(-Infinity, freq)).toBe(0);
        expect(Number.isFinite(annualiseAmount(Infinity, freq))).toBe(true);
        expect(Number.isFinite(annualiseAmount(-Infinity, freq))).toBe(true);
      }

      expect(deannualiseToMonthly(Infinity)).toBe(0);
      expect(deannualiseToMonthly(-Infinity)).toBe(0);
      expect(Number.isFinite(deannualiseToMonthly(Infinity))).toBe(true);
      expect(Number.isFinite(deannualiseToMonthly(-Infinity))).toBe(true);
    });

    it('guards Infinity and -Infinity inputs on calculateTaxAndLevy and calculateHecsHelpRepayment', () => {
      const zeroTax = {
        incomeTax: 0,
        medicareLevy: 0,
        totalTaxAndLevy: 0,
        effectiveTaxRate: 0
      };
      expect(calculateTaxAndLevy(Infinity)).toEqual(zeroTax);
      expect(calculateTaxAndLevy(-Infinity)).toEqual(zeroTax);

      const zeroHecs = {
        repaymentAnnual: 0,
        ratePercent: 0,
        marginalRatePercent: 0
      };
      expect(calculateHecsHelpRepayment(Infinity)).toEqual(zeroHecs);
      expect(calculateHecsHelpRepayment(-Infinity)).toEqual(zeroHecs);
    });

    it('returns finite values (zero NaN/Infinity) when calculatePartnerPosition receives Infinity or -Infinity fields', () => {
      const cases = [
        calculatePartnerPosition({
          id: 'p-inf',
          name: 'InfPartner',
          salary: Infinity,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: Infinity,
          salarySacrificeAmount: Infinity,
          salarySacrificeFrequency: 'monthly',
          taxDeductionsAnnual: Infinity,
          hasHecsHelpDebt: true,
          extraIncomes: [{ id: 'e1', label: 'InfExtra', amount: Infinity, frequency: 'monthly' }]
        }),
        calculatePartnerPosition({
          id: 'p-neg-inf',
          name: 'NegInfPartner',
          salary: -Infinity,
          salaryFrequency: 'weekly',
          superMode: 'fixed',
          superFixedAmount: -Infinity,
          superFixedFrequency: 'monthly',
          salarySacrificeAmount: -Infinity,
          taxDeductionsAnnual: -Infinity,
          hasHecsHelpDebt: true,
          extraIncomes: [{ id: 'e2', label: 'NegInfExtra', amount: -Infinity, frequency: 'annual' }]
        }),
        calculatePartnerPosition(
          {
            id: 'p-override-inf',
            salary: 100000,
            salaryFrequency: 'annual',
            hasHecsHelpDebt: true
          },
          Infinity,
          -Infinity
        ),
        calculatePartnerPosition(
          {
            id: 'p-pct-inf',
            salary: 100000,
            salaryFrequency: 'annual',
            hasHecsHelpDebt: true
          },
          null,
          Infinity
        )
      ];

      for (const pos of cases) {
        expect(pos).not.toBeNull();
        for (const [key, value] of Object.entries(pos!)) {
          if (typeof value === 'number') {
            expect(Number.isFinite(value), `Expected ${key} to be finite, got ${value}`).toBe(true);
            expect(Number.isNaN(value), `Expected ${key} not to be NaN`).toBe(false);
          }
        }
      }

      // Percentage override of Infinity falls back safely to 100% of salary
      expect(cases[3]!.primarySalaryAnnual).toBe(100000);
    });
  });
});
