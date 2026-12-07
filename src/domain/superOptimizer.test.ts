import { describe, it, expect } from 'vitest';
import { ATO_TAX_CONFIG } from '../config/atoTaxConfig.ts';
import {
  SUPER_SACRIFICE_PRESET_AMOUNTS,
  calculateSuperSacrificeOptimization
} from './superOptimizer.ts';
import type { SuperSacrificeSimulationResult } from './types.ts';

function expectAllFiniteMetrics(result: SuperSacrificeSimulationResult) {
  for (const [key, value] of Object.entries(result)) {
    if (typeof value === 'number') {
      expect(Number.isFinite(value), `Expected ${key} to be finite, got ${value}`).toBe(true);
      expect(Number.isNaN(value), `Expected ${key} not to be NaN`).toBe(false);
    }
  }
}

describe('Super Salary Sacrifice Optimizer — FY 2026-27 Domain Tests', () => {
  it('exports expected monthly sacrifice presets', () => {
    expect(SUPER_SACRIFICE_PRESET_AMOUNTS).toEqual([0, 250, 500, 1000, 1500]);
    expect(ATO_TAX_CONFIG.superConcessionalCapAnnual).toBe(32500);
  });

  describe('Concessional Cap Headroom, Recommended Max & Usage %', () => {
    it('computes exact $32,500 cap headroom, maxRecommendedMonthly, and usage % for Alex ($120k @ 12% SG)', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'Alex',
          salary: 120000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12,
          hasHecsHelpDebt: false,
          salarySacrificeAmount: 0,
          salarySacrificeFrequency: 'monthly',
          taxDeductionsAnnual: 1200,
          extraIncomes: [{ id: 'e1', label: 'Dividend Income', amount: 300, frequency: 'monthly' }]
        },
        proposedSacrificeMonthly: 1000
      });

      expect(result.partnerName).toBe('Alex');
      expect(result.employerSgAnnual).toBe(14400);
      expect(result.concessionalCapAnnual).toBe(32500);
      expect(result.remainingCapBeforeSacrificeAnnual).toBe(18100);
      expect(result.maxRecommendedMonthly).toBe(Math.floor(18100 / 12)); // $1,508/mo
      expect(result.proposedSacrificeAnnual).toBe(12000);
      expect(result.totalConcessionalAnnual).toBe(26400);
      expect(result.remainingCapAfterSacrificeAnnual).toBe(6100);
      expect(result.capExcessAnnual).toBe(0);
      expect(result.exceedsCap).toBe(false);
      expect(result.capUsagePercent).toBe(Math.round((26400 / 32500) * 100)); // 81%
    });

    it('handles exact $32,500 cap boundary without triggering breach', () => {
      // $100,000 @ 12% SG = $12,000; exact headroom = $20,500/yr
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'Boundary',
          salary: 100000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12
        },
        proposedSacrificeMonthly: 20500 / 12
      });

      expect(result.employerSgAnnual).toBe(12000);
      expect(result.remainingCapBeforeSacrificeAnnual).toBe(20500);
      expect(result.maxRecommendedMonthly).toBe(1708);
      expect(result.totalConcessionalAnnual).toBeCloseTo(32500, 6);
      expect(result.remainingCapAfterSacrificeAnnual).toBeCloseTo(0, 6);
      expect(result.capExcessAnnual).toBe(0);
      expect(result.exceedsCap).toBe(false);
      expect(result.capUsagePercent).toBe(100);
    });

    it('caps maxRecommendedMonthly at gross cash income when below remaining concessional cap', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'LowCash',
          salary: 18000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12
        },
        proposedSacrificeMonthly: 0
      });

      expect(result.employerSgAnnual).toBe(2160);
      expect(result.remainingCapBeforeSacrificeAnnual).toBe(30340);
      expect(result.maxRecommendedMonthly).toBe(Math.floor(18000 / 12)); // $1,500/mo
    });

    it('supports fixed-amount employer super mode in cap headroom math', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'FixedSuper',
          salary: 100000,
          salaryFrequency: 'annual',
          superMode: 'fixed',
          superFixedAmount: 15000,
          superFixedFrequency: 'annual'
        },
        proposedSacrificeMonthly: 1000
      });

      expect(result.employerSgAnnual).toBe(15000);
      expect(result.remainingCapBeforeSacrificeAnnual).toBe(17500);
      expect(result.maxRecommendedMonthly).toBe(Math.floor(17500 / 12)); // $1,458/mo
      expect(result.totalConcessionalAnnual).toBe(27000);
      expect(result.remainingCapAfterSacrificeAnnual).toBe(5500);
      expect(result.exceedsCap).toBe(false);
    });
  });

  describe('Concessional Cap Breach Detection', () => {
    it('detects exceedsCap and exact capExcessAnnual when SG + sacrifice exceeds $32,500', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'Alex',
          salary: 120000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12
        },
        proposedSacrificeMonthly: 2000 // $24,000 + $14,400 SG = $38,400
      });

      expect(result.totalConcessionalAnnual).toBe(38400);
      expect(result.exceedsCap).toBe(true);
      expect(result.capExcessAnnual).toBe(5900);
      expect(result.remainingCapAfterSacrificeAnnual).toBe(0);
      expect(result.capUsagePercent).toBe(100);
    });

    it('flags breach even at $0 sacrifice when employer SG alone exceeds $32,500', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'Exec',
          salary: 300000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12
        },
        proposedSacrificeMonthly: 0
      });

      expect(result.employerSgAnnual).toBe(36000);
      expect(result.remainingCapBeforeSacrificeAnnual).toBe(0);
      expect(result.remainingCapAfterSacrificeAnnual).toBe(0);
      expect(result.maxRecommendedMonthly).toBe(0);
      expect(result.exceedsCap).toBe(true);
      expect(result.capExcessAnnual).toBe(3500);
      expect(result.capUsagePercent).toBe(100);
    });
  });

  describe('FY 2026-27 Tax Arbitrage Across Marginal Brackets', () => {
    it('calculates exact arbitrage in the 30% bracket ($45,001–$135,000 + 2% Medicare - 15% fund tax = 17%)', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'Bracket30',
          salary: 100000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12
        },
        proposedSacrificeMonthly: 1000 // $12,000/yr: $100k -> $88k
      });

      expect(result.annualIncomeTaxSaved).toBeCloseTo(12000 * 0.32, 4); // $3,840
      expect(result.annualSuperFundTax).toBeCloseTo(12000 * 0.15, 4); // $1,800
      expect(result.netAnnualTaxAdvantage).toBeCloseTo(2040, 4);
      expect(result.effectiveTaxSavingPercent).toBeCloseTo(17, 4);
      expect(result.monthlyTakeHomeCostVsZero).toBeCloseTo(680, 4);
      expect(result.monthlyNetSuperBoostVsZero).toBeCloseTo(850, 4);
    });

    it('calculates exact arbitrage in the 37% bracket ($135,001–$190,000 + 2% Medicare - 15% fund tax = 24%)', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'Bracket37',
          salary: 170000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12
        },
        proposedSacrificeMonthly: 1000 // $12,000/yr: $170k -> $158k
      });

      expect(result.exceedsCap).toBe(false); // 20,400 SG + 12,000 = 32,400 <= 32,500
      expect(result.annualIncomeTaxSaved).toBeCloseTo(12000 * 0.39, 4); // $4,680
      expect(result.annualSuperFundTax).toBeCloseTo(12000 * 0.15, 4); // $1,800
      expect(result.netAnnualTaxAdvantage).toBeCloseTo(2880, 4);
      expect(result.effectiveTaxSavingPercent).toBeCloseTo(24, 4);
      expect(result.monthlyTakeHomeCostVsZero).toBeCloseTo(610, 4);
      expect(result.monthlyNetSuperBoostVsZero).toBeCloseTo(850, 4);
    });

    it('calculates exact arbitrage in the 45% bracket ($190,001+ + 2% Medicare - 15% fund tax = 32%)', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'Bracket45',
          salary: 220000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12
        },
        proposedSacrificeMonthly: 500 // $6,000/yr: $220k -> $214k
      });

      expect(result.exceedsCap).toBe(false); // 26,400 SG + 6,000 = 32,400 <= 32,500
      expect(result.annualIncomeTaxSaved).toBeCloseTo(6000 * 0.47, 4); // $2,820
      expect(result.annualSuperFundTax).toBeCloseTo(6000 * 0.15, 4); // $900
      expect(result.netAnnualTaxAdvantage).toBeCloseTo(1920, 4);
      expect(result.effectiveTaxSavingPercent).toBeCloseTo(32, 4);
      expect(result.monthlyTakeHomeCostVsZero).toBeCloseTo(265, 4);
      expect(result.monthlyNetSuperBoostVsZero).toBeCloseTo(425, 4);
    });

    it('calculates exact arbitrage in the 15% bracket ($18,201–$45,000 + 2% Medicare - 15% fund tax = 2%)', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'Bracket15',
          salary: 40000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12
        },
        proposedSacrificeMonthly: 500 // $6,000/yr: $40k -> $34k
      });

      expect(result.annualIncomeTaxSaved).toBeCloseTo(6000 * 0.17, 4); // $1,020
      expect(result.annualSuperFundTax).toBeCloseTo(6000 * 0.15, 4); // $900
      expect(result.netAnnualTaxAdvantage).toBeCloseTo(120, 4);
      expect(result.effectiveTaxSavingPercent).toBeCloseTo(2, 4);
    });
  });

  describe('Negative Tax Arbitrage Below $18,200 Tax-Free Threshold', () => {
    it('flags negative netAnnualTaxAdvantage where 15% super fund tax exceeds 2% Medicare-only saving', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'LowIncome',
          salary: 15000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12
        },
        proposedSacrificeMonthly: 500 // $6,000/yr: $15k -> $9k (0% income tax, 2% Medicare)
      });

      expect(result.annualIncomeTaxSaved).toBeCloseTo(6000 * 0.02, 4); // $120
      expect(result.annualSuperFundTax).toBeCloseTo(6000 * 0.15, 4); // $900
      expect(result.netAnnualTaxAdvantage).toBeCloseTo(-780, 4);
      expect(result.netAnnualTaxAdvantage).toBeLessThan(0);
      expect(result.effectiveTaxSavingPercent).toBeCloseTo(-13, 4);
    });

    it('remains negative right at the $18,200 tax-free ceiling', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'ThresholdEdge',
          salary: 18200,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12
        },
        proposedSacrificeMonthly: 200 // $2,400/yr
      });

      expect(result.annualIncomeTaxSaved).toBeCloseTo(48, 4);
      expect(result.annualSuperFundTax).toBeCloseTo(360, 4);
      expect(result.netAnnualTaxAdvantage).toBeCloseTo(-312, 4);
      expect(result.netAnnualTaxAdvantage).toBeLessThan(0);
    });
  });

  describe('Reportable Super HECS / HELP Invariance', () => {
    it('keeps HECS repayment unchanged (hecsUnchanged: true) when salary sacrificing', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p2',
          name: 'Sam',
          salary: 100000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12,
          hasHecsHelpDebt: true,
          taxDeductionsAnnual: 0,
          salarySacrificeAmount: 0
        },
        proposedSacrificeMonthly: 1000 // $12,000/yr reportable super added back to repayment income
      });

      const expectedHecsAnnual = (100000 - 69528) * 0.15; // $4,570.80
      expect(result.hecsUnchanged).toBe(true);
      expect(result.hecsRepaymentAnnual).toBeCloseTo(expectedHecsAnnual, 4);
    });

    it('keeps HECS repayment unchanged even when sacrifice pulls taxable income below $69,528', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p2',
          name: 'Sam',
          salary: 75000,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: 12,
          hasHecsHelpDebt: true,
          taxDeductionsAnnual: 0
        },
        proposedSacrificeMonthly: 1000 // Taxable drops to $63k, repayment income remains $75k
      });

      const expectedHecsAnnual = (75000 - 69528) * 0.15; // $820.80
      expect(result.hecsUnchanged).toBe(true);
      expect(result.hecsRepaymentAnnual).toBeCloseTo(expectedHecsAnnual, 4);
    });

    it('sets hecsUnchanged to false when partner has no HECS/HELP debt', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'Alex',
          salary: 120000,
          salaryFrequency: 'annual',
          hasHecsHelpDebt: false
        },
        proposedSacrificeMonthly: 1000
      });

      expect(result.hecsRepaymentAnnual).toBe(0);
      expect(result.hecsUnchanged).toBe(false);
    });
  });

  describe('5-Year Compounding Wealth & Deltas vs Current', () => {
    it('computes 5-year compounded super boost at default 6% vs custom 0% return rate', () => {
      const basePartner = {
        id: 'p1',
        name: 'Alex',
        salary: 120000,
        salaryFrequency: 'annual' as const,
        superMode: 'rate' as const,
        superRate: 12
      };

      const default6Pct = calculateSuperSacrificeOptimization({
        partner: basePartner,
        proposedSacrificeMonthly: 1000
      });
      const expectedFactor6Pct = (Math.pow(1.06, 5) - 1) / 0.06;
      expect(default6Pct.fiveYearExtraSuperWealth).toBeCloseTo(10200 * expectedFactor6Pct, 4);

      const zeroReturn = calculateSuperSacrificeOptimization({
        partner: basePartner,
        proposedSacrificeMonthly: 1000,
        annualReturnRate: 0
      });
      expect(zeroReturn.fiveYearExtraSuperWealth).toBeCloseTo(10200 * 5, 4); // $51,000

      const zeroYears = calculateSuperSacrificeOptimization({
        partner: basePartner,
        proposedSacrificeMonthly: 1000,
        annualReturnRate: 0.06,
        years: 0
      });
      expect(zeroYears.fiveYearExtraSuperWealth).toBe(0);
    });

    it('computes incremental deltas relative to an existing salary sacrifice amount', () => {
      const result = calculateSuperSacrificeOptimization({
        partner: {
          id: 'p1',
          name: 'Alex',
          salary: 100000,
          salaryFrequency: 'annual',
          salarySacrificeAmount: 500,
          salarySacrificeFrequency: 'monthly'
        },
        proposedSacrificeMonthly: 1000
      });

      expect(result.currentSacrificeMonthly).toBe(500);
      expect(result.monthlyTakeHomeDeltaVsCurrent).toBeCloseTo(-340, 4);
      expect(result.monthlyNetSuperDeltaVsCurrent).toBeCloseTo(425, 4);
    });
  });

  describe('Invalid, Negative, Infinity, NaN & Null Input Resilience', () => {
    it('produces zero NaN or Infinity outputs across malformed, negative, Infinity, and null inputs', () => {
      const malformedInputs = [
        null as never,
        undefined as never,
        { partner: null, proposedSacrificeMonthly: 1000 },
        { partner: undefined, proposedSacrificeMonthly: Infinity },
        {
          partner: {
            id: 'p1',
            name: 'Corrupt',
            salary: Infinity,
            salarySacrificeAmount: -Infinity,
            taxDeductionsAnnual: Number.NaN,
            superRate: Infinity
          },
          proposedSacrificeMonthly: -500
        },
        {
          partner: {
            id: 'p1',
            salary: -50000,
            salarySacrificeAmount: Number.NaN,
            extraIncomes: [{ id: 'e1', label: 'Bad', amount: Infinity, frequency: 'monthly' as const }]
          },
          proposedSacrificeMonthly: -Infinity,
          annualReturnRate: Infinity,
          years: Number.NaN
        },
        {
          partner: {
            id: 'p1',
            salary: 100000
          },
          proposedSacrificeMonthly: Number.NaN,
          annualReturnRate: -0.25,
          years: Infinity
        },
        {
          partner: {
            id: 'p1',
            salary: 100000
          },
          proposedSacrificeMonthly: 1000,
          annualReturnRate: 0.06,
          years: 100000 // Math.pow(1.06, 100000) overflows to Infinity -> must fall back safely
        }
      ];

      for (const input of malformedInputs) {
        const result = calculateSuperSacrificeOptimization(input);
        expectAllFiniteMetrics(result);
        expect(result.proposedSacrificeMonthly).toBeGreaterThanOrEqual(0);
        expect(result.maxRecommendedMonthly).toBeGreaterThanOrEqual(0);
        expect(result.fiveYearExtraSuperWealth).toBeGreaterThanOrEqual(0);
      }
    });
  });
});
