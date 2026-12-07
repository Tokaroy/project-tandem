import { describe, it, expect } from 'vitest';
import { ATO_TAX_CONFIG } from '../config/atoTaxConfig.ts';
import { calculateHousehold } from './calculator.ts';
import { DEFAULT_APP_STATE } from '../state/defaults.ts';
import {
  getMarginalTaxBracketInfo,
  calculateEmergencyRunwayMonths,
  calculatePartnerEquityParity,
  calculateFiveYearWealthProjection,
  calculateHouseholdInsights,
  getCalendarMonthContext,
  calculateContextualInsight,
  calculateCloseoutMetrics
} from './insights.ts';

describe('domain/insights â€” Pure Household Intelligence Calculations', () => {
  describe('getMarginalTaxBracketInfo', () => {
    it('evaluates every ATO FY 2026-27 bracket boundary accurately against ATO_TAX_CONFIG', () => {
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
        ratePercent: 15,
        rateLabel: '15%',
        nextThreshold: 45000,
        distanceToNext: 26799
      });

      expect(getMarginalTaxBracketInfo(45000, ATO_TAX_CONFIG)).toEqual({
        ratePercent: 15,
        rateLabel: '15%',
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

  describe('getCalendarMonthContext', () => {
    it('returns deterministic monthKey, month names, and year for a valid Date', () => {
      const ctx = getCalendarMonthContext(new Date(2026, 3, 15)); // April 2026
      expect(ctx).toEqual({
        monthKey: '2026-04',
        currentMonthName: 'April',
        nextMonthName: 'May',
        currentYear: 2026
      });
    });

    it('wraps December to January cleanly while keeping currentYear in December', () => {
      const decCtx = getCalendarMonthContext(new Date(2026, 11, 20)); // December 2026
      expect(decCtx).toEqual({
        monthKey: '2026-12',
        currentMonthName: 'December',
        nextMonthName: 'January',
        currentYear: 2026
      });
    });

    it('falls back to current date when passed invalid Date or non-Date values', () => {
      const now = new Date();
      const expectedYear = now.getFullYear();
      const expectedMonthKey = `${expectedYear}-${String(now.getMonth() + 1).padStart(2, '0')}`;

      for (const badInput of [new Date('not-a-date'), null, undefined, '2026-12', 12345, {}]) {
        const ctx = getCalendarMonthContext(badInput as never);
        expect(ctx.monthKey).toBe(expectedMonthKey);
        expect(ctx.currentYear).toBe(expectedYear);
        expect(ctx.currentMonthName.length).toBeGreaterThan(0);
        expect(ctx.nextMonthName.length).toBeGreaterThan(0);
      }
    });
  });

  describe('calculateContextualInsight', () => {
    it('reports clearing savings target when post-rise cashflow meets or exceeds target', () => {
      const insight = calculateContextualInsight({
        expenses: [
          { id: 'x1', label: 'Rent / Mortgage', amount: 3000, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' },
          { id: 'x2', label: 'Groceries', amount: 250, frequency: 'weekly', assignedTo: 'shared', category: 'Living' }
        ],
        netCashflowMonthly: 2500,
        savingsTargetMonthly: 1500,
        stressRiseMonthly: 500
      });

      expect(insight.canModel).toBe(true);
      expect(insight.topLabel).toBe('Rent / Mortgage');
      expect(insight.topCategory).toBe('Housing');
      expect(insight.clearsTargetAfterRise).toBe(true);
      expect(insight.shortfallMonthly).toBe(0);
      expect(insight.headline).toContain('Rent / Mortgage is ');
      expect(insight.headline).toContain('A $500/mo rise still clears your savings target.');
    });

    it('reports monthly shortfall copy when post-rise cashflow drops below savings target', () => {
      const insight = calculateContextualInsight({
        expenses: [
          { id: 'x1', label: 'Rent', amount: 4000, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
        ],
        netCashflowMonthly: 1700,
        savingsTargetMonthly: 1500,
        stressRiseMonthly: 500
      });

      expect(insight.canModel).toBe(true);
      expect(insight.clearsTargetAfterRise).toBe(false);
      expect(insight.shortfallMonthly).toBe(300);
      expect(insight.headline).toBe(
        'Rent is 100% of your spending. A $500/mo rise leaves you $300/mo short of your savings target.'
      );
    });

    it('reports surplus copy when savingsTargetMonthly is $0 and buffer covers the rise', () => {
      const insight = calculateContextualInsight({
        expenses: [
          { id: 'x1', label: 'Utilities', amount: 500, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
        ],
        netCashflowMonthly: 1200,
        savingsTargetMonthly: 0,
        stressRiseMonthly: 500
      });

      expect(insight.canModel).toBe(true);
      expect(insight.clearsTargetAfterRise).toBe(true);
      expect(insight.shortfallMonthly).toBe(0);
      expect(insight.headline).toBe(
        'Utilities is 100% of your spending. A $500/mo rise still leaves $700/mo surplus.'
      );
    });

    it('returns canModel: false when expenses are empty or total $0', () => {
      const emptyRes = calculateContextualInsight({
        expenses: [],
        netCashflowMonthly: 2000,
        savingsTargetMonthly: 1000
      });
      expect(emptyRes.canModel).toBe(false);
      expect(emptyRes.topLabel).toBeNull();
      expect(emptyRes.topMonthly).toBe(0);
      expect(emptyRes.sharePercent).toBe(0);
      expect(emptyRes.headline).toMatch(/Add recurring expenses/i);

      const zeroRes = calculateContextualInsight({
        expenses: [
          { id: 'x1', label: 'Zero item', amount: 0, frequency: 'monthly', assignedTo: 'shared', category: 'General' },
          { id: 'x2', label: 'Negative item', amount: -200, frequency: 'monthly', assignedTo: 'shared', category: 'General' }
        ],
        netCashflowMonthly: 400,
        savingsTargetMonthly: 1000,
        stressRiseMonthly: 500
      });
      expect(zeroRes.canModel).toBe(false);
      expect(zeroRes.clearsTargetAfterRise).toBe(false);
      expect(zeroRes.shortfallMonthly).toBe(1100);
    });

    it('guards negative, NaN, and malformed inputs and ranks annualised expenses accurately', () => {
      const guarded = calculateContextualInsight({
        expenses: [
          null as never,
          { id: 'x1', label: '   ', amount: 12000, frequency: 'annual', assignedTo: 'shared', category: '' },
          { id: 'x2', label: 'Gym', amount: Number.NaN, frequency: 'monthly', assignedTo: 'p1', category: 'Personal' },
          { id: 'x3', label: 'Streaming', amount: 20, frequency: 'monthly', assignedTo: 'shared', category: 'Personal' }
        ],
        netCashflowMonthly: Number.NaN,
        savingsTargetMonthly: -500,
        stressRiseMonthly: Number.NaN
      });

      expect(guarded.canModel).toBe(true);
      expect(guarded.topLabel).toBe('Top outgoing');
      expect(guarded.topCategory).toBe('General');
      expect(guarded.topMonthly).toBe(1000);
      expect(guarded.stressRiseMonthly).toBe(500);
      expect(guarded.clearsTargetAfterRise).toBe(false);
      expect(guarded.shortfallMonthly).toBe(500);

      const negStress = calculateContextualInsight({
        expenses: [{ id: 'x1', label: 'Rent', amount: 2000, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }],
        netCashflowMonthly: 1000,
        savingsTargetMonthly: 500,
        stressRiseMonthly: -300
      });
      expect(negStress.stressRiseMonthly).toBe(0);
      expect(negStress.clearsTargetAfterRise).toBe(true);
    });
  });

  describe('calculateCloseoutMetrics', () => {
    it('computes on-target count, YTD saved scoped to currentYear, and isCurrentMonthClosed', () => {
      const metrics = calculateCloseoutMetrics(
        [
          {
            monthKey: '2025-12',
            closedAt: '2025-12-31T00:00:00.000Z',
            netCashflowMonthly: 2000,
            savingsTargetMonthly: 1500,
            savedAmount: 1500,
            hitTarget: true
          },
          {
            monthKey: '2026-01',
            closedAt: '2026-01-31T00:00:00.000Z',
            netCashflowMonthly: 1800,
            savingsTargetMonthly: 1500,
            savedAmount: 1500,
            hitTarget: true
          },
          {
            monthKey: '2026-02',
            closedAt: '2026-02-28T00:00:00.000Z',
            netCashflowMonthly: 1000,
            savingsTargetMonthly: 1500,
            savedAmount: 1000,
            hitTarget: false
          }
        ],
        2026,
        '2026-02'
      );

      expect(metrics).toEqual({
        monthsOnTarget: 2,
        totalClosedMonths: 3,
        ytdSaved: 2500,
        isCurrentMonthClosed: true
      });
    });

    it('deduplicates duplicate monthKey entries using the latest record without double counting', () => {
      const metrics = calculateCloseoutMetrics(
        [
          {
            monthKey: '2026-03',
            closedAt: '2026-03-30T00:00:00.000Z',
            netCashflowMonthly: 1000,
            savingsTargetMonthly: 1500,
            savedAmount: 1000,
            hitTarget: false
          },
          {
            monthKey: ' 2026-03 ',
            closedAt: '2026-03-31T00:00:00.000Z',
            netCashflowMonthly: 2100,
            savingsTargetMonthly: 1500,
            savedAmount: 1500,
            hitTarget: true
          }
        ],
        2026,
        '2026-03'
      );

      expect(metrics).toEqual({
        monthsOnTarget: 1,
        totalClosedMonths: 1,
        ytdSaved: 1500,
        isCurrentMonthClosed: true
      });
    });

    it('guards invalid currentYear, non-array closedMonths, invalid monthKeys, and negative/NaN savedAmount', () => {
      const currentYear = new Date().getFullYear();
      const metrics = calculateCloseoutMetrics(
        [
          null as never,
          { monthKey: '2026-13', closedAt: '', netCashflowMonthly: 1000, savingsTargetMonthly: 1000, savedAmount: 1000, hitTarget: true },
          { monthKey: 'invalid', closedAt: '', netCashflowMonthly: 1000, savingsTargetMonthly: 1000, savedAmount: 1000, hitTarget: true },
          {
            monthKey: `${currentYear}-01`,
            closedAt: '',
            netCashflowMonthly: 1000,
            savingsTargetMonthly: 1500,
            savedAmount: -400,
            hitTarget: false
          },
          {
            monthKey: `${currentYear}-02`,
            closedAt: '',
            netCashflowMonthly: 2000,
            savingsTargetMonthly: 1500,
            savedAmount: Number.NaN,
            hitTarget: true
          }
        ],
        Number.NaN,
        `${currentYear}-03`
      );

      expect(metrics).toEqual({
        monthsOnTarget: 1,
        totalClosedMonths: 2,
        ytdSaved: 0,
        isCurrentMonthClosed: false
      });

      expect(calculateCloseoutMetrics(null as never, 2026)).toEqual({
        monthsOnTarget: 0,
        totalClosedMonths: 0,
        ytdSaved: 0,
        isCurrentMonthClosed: false
      });
    });
  });
});
