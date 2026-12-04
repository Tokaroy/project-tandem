import { describe, it, expect } from 'vitest';
import { ATO_TAX_CONFIG } from '../config/atoTaxConfig.ts';
import { calculateHousehold } from './calculator.ts';
import { DEFAULT_APP_STATE } from '../state/defaults.ts';
import {
  getMarginalTaxBracketInfo,
  calculateEmergencyRunwayMonths,
  calculatePartnerEquityParity,
  calculateFiveYearWealthProjection,
  calculateHouseholdInsights
} from './insights.ts';

describe('domain/insights â€” Pure Household Intelligence Calculations', () => {
  describe('getMarginalTaxBracketInfo', () => {
    it('evaluates every ATO Stage 3 bracket boundary accurately against ATO_TAX_CONFIG', () => {
      expect(getMarginalTaxBracketInfo(0, ATO_TAX_CONFIG)).toEqual({
        ratePercent: 0,
        rateLabel: '0%',
        nextThreshold: 18200,
        distanceToNext: 18200
      });

      expect(getMarginalTaxBracketInfo(18200, ATO_TAX_CONFIG)).toEqual({
        ratePercent: 0,
        rateLabel: '0%',
        nextThreshold: 18200,
        distanceToNext: 0
      });

      expect(getMarginalTaxBracketInfo(18201, ATO_TAX_CONFIG)).toEqual({
        ratePercent: 16,
        rateLabel: '16%',
        nextThreshold: 45000,
        distanceToNext: 26799
      });

      expect(getMarginalTaxBracketInfo(45000, ATO_TAX_CONFIG)).toEqual({
        ratePercent: 16,
        rateLabel: '16%',
        nextThreshold: 45000,
        distanceToNext: 0
      });

      expect(getMarginalTaxBracketInfo(45001, ATO_TAX_CONFIG)).toEqual({
        ratePercent: 30,
        rateLabel: '30%',
        nextThreshold: 135000,
        distanceToNext: 89999
      });

      expect(getMarginalTaxBracketInfo(135000, ATO_TAX_CONFIG)).toEqual({
        ratePercent: 30,
        rateLabel: '30%',
        nextThreshold: 135000,
        distanceToNext: 0
      });

      expect(getMarginalTaxBracketInfo(135001, ATO_TAX_CONFIG)).toEqual({
        ratePercent: 37,
        rateLabel: '37%',
        nextThreshold: 190000,
        distanceToNext: 54999
      });

      expect(getMarginalTaxBracketInfo(190000, ATO_TAX_CONFIG)).toEqual({
        ratePercent: 37,
        rateLabel: '37%',
        nextThreshold: 190000,
        distanceToNext: 0
      });

      expect(getMarginalTaxBracketInfo(250000, ATO_TAX_CONFIG)).toEqual({
        ratePercent: 45,
        rateLabel: '45%',
        nextThreshold: null,
        distanceToNext: 0
      });
    });

    it('handles negative, NaN, and empty tax bracket config safely', () => {
      expect(getMarginalTaxBracketInfo(-5000)).toEqual({
        ratePercent: 0,
        rateLabel: '0%',
        nextThreshold: 18200,
        distanceToNext: 18200
      });

      expect(getMarginalTaxBracketInfo(Number.NaN)).toEqual({
        ratePercent: 0,
        rateLabel: '0%',
        nextThreshold: 18200,
        distanceToNext: 18200
      });

      expect(getMarginalTaxBracketInfo(120000, { taxBrackets: [] })).toEqual({
        ratePercent: 0,
        rateLabel: '0%',
        nextThreshold: null,
        distanceToNext: 0
      });

      expect(getMarginalTaxBracketInfo(120000, null as never)).toEqual({
        ratePercent: 0,
        rateLabel: '0%',
        nextThreshold: null,
        distanceToNext: 0
      });
    });
  });

  describe('calculateEmergencyRunwayMonths', () => {
    it('returns "6+" when fixed monthly commitments are 0 or negative', () => {
      expect(calculateEmergencyRunwayMonths(1500, 0)).toBe('6+');
      expect(calculateEmergencyRunwayMonths(0, 0)).toBe('6+');
      expect(calculateEmergencyRunwayMonths(1500, -250)).toBe('6+');
      expect(calculateEmergencyRunwayMonths(1500, Number.NaN)).toBe('6+');
    });

    it('computes 6 months of target reserves divided by fixed monthly costs to 1 decimal', () => {
      expect(calculateEmergencyRunwayMonths(1500, 3000)).toBe('3.0');
      expect(calculateEmergencyRunwayMonths(2000, 3500)).toBe('3.4');
      expect(calculateEmergencyRunwayMonths(0, 3000)).toBe('0.0');
      expect(calculateEmergencyRunwayMonths(-500, 3000)).toBe('0.0');
    });
  });

  describe('calculatePartnerEquityParity', () => {
    it('defaults to 50/50 split when combined spendable income is 0 or negative', () => {
      expect(calculatePartnerEquityParity(0, 0)).toEqual({ p1EquityPct: 50, p2EquityPct: 50 });
      expect(calculatePartnerEquityParity(-100, -200)).toEqual({ p1EquityPct: 50, p2EquityPct: 50 });
      expect(calculatePartnerEquityParity(Number.NaN, undefined)).toEqual({ p1EquityPct: 50, p2EquityPct: 50 });
    });

    it('calculates equity parity summing strictly to 100%', () => {
      expect(calculatePartnerEquityParity(7500, 2500)).toEqual({ p1EquityPct: 75, p2EquityPct: 25 });

      const uneven = calculatePartnerEquityParity(1000, 2000);
      expect(uneven).toEqual({ p1EquityPct: 33, p2EquityPct: 67 });
      expect(uneven.p1EquityPct + uneven.p2EquityPct).toBe(100);
    });
  });

  describe('calculateFiveYearWealthProjection', () => {
    it('projects 5-year surplus + compounded super with liquidSharePct + superSharePct === 100', () => {
      const proj = calculateFiveYearWealthProjection(2000, 1500, 0.06);
      const expectedLiquid = 2000 * 12 * 5;
      const expectedFactor = (Math.pow(1.06, 5) - 1) / 0.06;
      const expectedSuper = 1500 * 12 * expectedFactor;

      expect(proj.netSurplus5Yr).toBe(expectedLiquid);
      expect(proj.super5YrCompound).toBeCloseTo(expectedSuper, 6);
      expect(proj.total5YrWealth).toBeCloseTo(expectedLiquid + expectedSuper, 6);
      expect(proj.liquidSharePct + proj.superSharePct).toBe(100);
    });

    it('clamps deficit cashflow to $0 liquid surplus and preserves 100% share total', () => {
      const deficit = calculateFiveYearWealthProjection(-1200, 1000);
      expect(deficit.netSurplus5Yr).toBe(0);
      expect(deficit.super5YrCompound).toBeGreaterThan(0);
      expect(deficit.liquidSharePct).toBe(0);
      expect(deficit.superSharePct).toBe(100);
      expect(deficit.liquidSharePct + deficit.superSharePct).toBe(100);
    });

    it('returns 50/50 split on $0 total wealth and guards non-finite inputs', () => {
      const zero = calculateFiveYearWealthProjection(0, 0);
      expect(zero).toEqual({
        netSurplus5Yr: 0,
        super5YrCompound: 0,
        total5YrWealth: 0,
        liquidSharePct: 50,
        superSharePct: 50
      });

      const nonFinite = calculateFiveYearWealthProjection(Number.NaN, Infinity, Number.NaN);
      expect(nonFinite).toEqual({
        netSurplus5Yr: 0,
        super5YrCompound: 0,
        total5YrWealth: 0,
        liquidSharePct: 50,
        superSharePct: 50
      });

      const zeroReturnRate = calculateFiveYearWealthProjection(1000, 500, 0);
      expect(zeroReturnRate.super5YrCompound).toBe(500 * 12 * 5);
      expect(zeroReturnRate.liquidSharePct + zeroReturnRate.superSharePct).toBe(100);

      const negReturnRate = calculateFiveYearWealthProjection(1000, 500, -0.05);
      expect(negReturnRate.super5YrCompound).toBe(500 * 12 * 5);
      expect(negReturnRate.liquidSharePct + negReturnRate.superSharePct).toBe(100);
    });
  });

  describe('calculateHouseholdInsights', () => {
    it('aggregates all insight sub-models consistently from baseline calculation', () => {
      const calc = calculateHousehold(DEFAULT_APP_STATE);
      const insights = calculateHouseholdInsights({
        baseline: calc.baseline,
        expenses: DEFAULT_APP_STATE.expenses,
        savingsTargetMonthly: DEFAULT_APP_STATE.savingsTargetMonthly
      });

      expect(insights.expenseSummary.totalMonthly).toBeCloseTo(calc.baseline.totalExpensesMonthly, 6);
      expect(insights.expenseSummary.fixedRatio + insights.expenseSummary.flexibleRatio).toBe(100);
      expect(insights.p1Bracket.rateLabel).toBe('30%');
      expect(insights.p2Bracket.rateLabel).toBe('30%');
      expect(Number(insights.runwayMonths)).toBeGreaterThan(0);
      expect(insights.equity.p1EquityPct + insights.equity.p2EquityPct).toBe(100);
      expect(insights.wealth.liquidSharePct + insights.wealth.superSharePct).toBe(100);
      expect(insights.wealth.total5YrWealth).toBeGreaterThan(0);
    });

    it('handles empty/missing baseline safely without throwing', () => {
      const empty = calculateHouseholdInsights({ baseline: null, expenses: [], savingsTargetMonthly: 0 });
      expect(empty.runwayMonths).toBe('6+');
      expect(empty.equity).toEqual({ p1EquityPct: 50, p2EquityPct: 50 });
      expect(empty.wealth.liquidSharePct + empty.wealth.superSharePct).toBe(100);
    });
  });
});
