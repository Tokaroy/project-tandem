import { ATO_TAX_CONFIG } from '../config/atoTaxConfig.ts';
import { formatMoney } from '../utils/formatters.ts';
import { annualiseAmount, deannualiseToMonthly } from './calculator.ts';
import { summariseExpensesByType } from './categories.ts';
import type {
  AtoTaxConfig,
  CalendarMonthContext,
  ClosedMonthRecord,
  CloseoutMetrics,
  ContextualInsight,
  Expense,
  FiveYearWealthProjection,
  HouseholdInsights,
  HouseholdSnapshot,
  MarginalBracketInfo,
  PartnerEquityParity
} from './types.ts';

const ENGLISH_MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
] as const;

const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * Derives marginal tax bracket metadata directly from the ATO tax bracket configuration.
 */
export function getMarginalTaxBracketInfo(
  taxableIncomeAnnual: number | string | null | undefined,
  taxConfig: Partial<AtoTaxConfig> = ATO_TAX_CONFIG
): MarginalBracketInfo {
  const income = Math.max(0, Number(taxableIncomeAnnual) || 0);
  const brackets = Array.isArray(taxConfig?.taxBrackets) ? taxConfig.taxBrackets : [];

  if (brackets.length === 0) {
    return {
      ratePercent: 0,
      rateLabel: '0%',
      nextThreshold: null,
      distanceToNext: 0
    };
  }

  const currentBracket =
    brackets.find((b) => income <= b.max) || brackets[brackets.length - 1];

  const ratePercent = Math.round((currentBracket.rate || 0) * 100);
  const hasNextThreshold = Number.isFinite(currentBracket.max);

  return {
    ratePercent,
    rateLabel: `${ratePercent}%`,
    nextThreshold: hasNextThreshold ? currentBracket.max : null,
    distanceToNext: hasNextThreshold ? Math.max(0, currentBracket.max - income) : 0
  };
}

/**
 * Estimates emergency runway coverage in months assuming 6 months of accumulated target reserves.
 */
export function calculateEmergencyRunwayMonths(
  savingsTargetMonthly: number | string | null | undefined,
  fixedMonthly: number | string | null | undefined
): string {
  const reserves = Math.max(0, Number(savingsTargetMonthly) || 0);
  const fixed = Math.max(0, Number(fixedMonthly) || 0);
  if (fixed <= 0) return '6+';
  return ((reserves * 6) / fixed).toFixed(1);
}

/**
 * Computes post-tax spendable income equity split between both partners.
 */
export function calculatePartnerEquityParity(
  p1UsableMonthly: number | string | null | undefined,
  p2UsableMonthly: number | string | null | undefined
): PartnerEquityParity {
  const p1 = Math.max(0, Number(p1UsableMonthly) || 0);
  const p2 = Math.max(0, Number(p2UsableMonthly) || 0);
  const combined = p1 + p2;

  if (combined <= 0) {
    return { p1EquityPct: 50, p2EquityPct: 50 };
  }

  const p1EquityPct = Math.round((p1 / combined) * 100);
  return {
    p1EquityPct,
    p2EquityPct: 100 - p1EquityPct
  };
}

/**
 * Projects 5-year household liquid cash surplus plus compounded superannuation wealth.
 */
export function calculateFiveYearWealthProjection(
  netCashflowMonthly: number | string | null | undefined,
  totalSuperMonthly: number | string | null | undefined,
  annualReturnRate = 0.06
): FiveYearWealthProjection {
  const rawNet = Number(netCashflowMonthly);
  const netSurplusMonthly = Number.isFinite(rawNet) ? rawNet : 0;
  const netSurplus5Yr = Math.max(0, netSurplusMonthly * 12 * 5);
  const rawSuper = Number(totalSuperMonthly);
  const superAnnual = Number.isFinite(rawSuper) ? Math.max(0, rawSuper) * 12 : 0;
  const r = Number(annualReturnRate);
  const compoundFactor = Number.isFinite(r) && r > 0 ? (Math.pow(1 + r, 5) - 1) / r : 5;
  const super5YrCompound = superAnnual * compoundFactor;
  const total5YrWealth = netSurplus5Yr + super5YrCompound;
  const liquidSharePct =
    total5YrWealth > 0
      ? Math.min(100, Math.max(0, Math.round((netSurplus5Yr / total5YrWealth) * 100)))
      : 50;
  const superSharePct = total5YrWealth > 0 ? Math.max(0, 100 - liquidSharePct) : 50;

  return {
    netSurplus5Yr,
    super5YrCompound,
    total5YrWealth,
    liquidSharePct,
    superSharePct
  };
}

export interface CalculateHouseholdInsightsInput {
  baseline: HouseholdSnapshot | null | undefined;
  expenses?: Expense[];
  savingsTargetMonthly?: number;
  taxConfig?: AtoTaxConfig;
}

/**
 * Aggregates all Household Intelligence insights from pure domain primitives.
 */
export function calculateHouseholdInsights({
  baseline,
  expenses = [],
  savingsTargetMonthly = 0,
  taxConfig = ATO_TAX_CONFIG
}: CalculateHouseholdInsightsInput): HouseholdInsights {
  const p1 = baseline?.p1;
  const p2 = baseline?.p2;
  const expenseSummary = summariseExpensesByType(expenses);

  const p1Bracket = getMarginalTaxBracketInfo(p1?.taxableIncomeAnnual || 0, taxConfig);
  const p2Bracket = getMarginalTaxBracketInfo(p2?.taxableIncomeAnnual || 0, taxConfig);

  const runwayMonths = calculateEmergencyRunwayMonths(
    savingsTargetMonthly,
    expenseSummary.fixedMonthly
  );

  const equity = calculatePartnerEquityParity(
    p1?.spendableIncomeMonthly || 0,
    p2?.spendableIncomeMonthly || 0
  );

  const wealth = calculateFiveYearWealthProjection(
    baseline?.netCashflowMonthly || 0,
    baseline?.totalSuperMonthly || 0
  );

  return {
    expenseSummary,
    p1Bracket,
    p2Bracket,
    runwayMonths,
    equity,
    wealth
  };
}

/**
 * Returns deterministic calendar month metadata without relying on locale-dependent formatting.
 */
export function getCalendarMonthContext(referenceDate: Date = new Date()): CalendarMonthContext {
  const safeDate =
    referenceDate instanceof Date && !Number.isNaN(referenceDate.getTime())
      ? referenceDate
      : new Date();
  const currentYear = safeDate.getFullYear();
  const monthIdx = safeDate.getMonth();
  const nextMonthIdx = (monthIdx + 1) % 12;
  const paddedMonth = String(monthIdx + 1).padStart(2, '0');

  return {
    monthKey: `${currentYear}-${paddedMonth}`,
    currentMonthName: ENGLISH_MONTH_NAMES[monthIdx],
    nextMonthName: ENGLISH_MONTH_NAMES[nextMonthIdx],
    currentYear
  };
}

export interface CalculateContextualInsightInput {
  expenses?: Expense[];
  netCashflowMonthly?: number;
  savingsTargetMonthly?: number;
  stressRiseMonthly?: number;
}

/**
 * Computes a live contextual stress-test callout grounded in actual household expenses and buffer.
 */
export function calculateContextualInsight(
  input: CalculateContextualInsightInput = {}
): ContextualInsight {
  const {
    expenses = [],
    netCashflowMonthly = 0,
    savingsTargetMonthly = 0,
    stressRiseMonthly = 500
  } = input && typeof input === 'object' ? input : {};
  const rawStress = Number(stressRiseMonthly);
  const safeStressRise = Number.isFinite(rawStress) ? Math.max(0, rawStress) : 500;
  const rawTarget = Number(savingsTargetMonthly);
  const safeTarget = Number.isFinite(rawTarget) ? Math.max(0, rawTarget) : 0;
  const rawNet = Number(netCashflowMonthly);
  const safeNet = Number.isFinite(rawNet) ? rawNet : 0;

  let totalMonthly = 0;
  let topLabel: string | null = null;
  let topCategory: string | null = null;
  let topMonthly = 0;

  if (Array.isArray(expenses)) {
    for (const exp of expenses) {
      if (!exp || typeof exp !== 'object') continue;
      const monthly = Math.max(0, deannualiseToMonthly(annualiseAmount(exp.amount, exp.frequency)));
      if (!Number.isFinite(monthly) || monthly <= 0) continue;

      totalMonthly += monthly;
      if (monthly > topMonthly) {
        topMonthly = monthly;
        topLabel = typeof exp.label === 'string' && exp.label.trim() ? exp.label.trim() : 'Top outgoing';
        topCategory = typeof exp.category === 'string' && exp.category.trim() ? exp.category.trim() : 'General';
      }
    }
  }

  const postRiseNet = safeNet - safeStressRise;
  const clearsTargetAfterRise = postRiseNet >= safeTarget;
  const shortfallMonthly = Math.max(0, safeTarget - postRiseNet);

  if (totalMonthly <= 0 || !topLabel) {
    return {
      topLabel: null,
      topCategory: null,
      topMonthly: 0,
      sharePercent: 0,
      stressRiseMonthly: safeStressRise,
      clearsTargetAfterRise,
      shortfallMonthly,
      headline: 'Add recurring expenses to stress-test your household buffer against cost rises.',
      canModel: false
    };
  }

  const sharePercent = Math.max(1, Math.min(100, Math.round((topMonthly / totalMonthly) * 100)));
  let headline: string;
  if (clearsTargetAfterRise && safeTarget > 0) {
    headline = `${topLabel} is ${sharePercent}% of your spending. A ${formatMoney(safeStressRise)}/mo rise still clears your savings target.`;
  } else if (clearsTargetAfterRise) {
    headline = `${topLabel} is ${sharePercent}% of your spending. A ${formatMoney(safeStressRise)}/mo rise still leaves ${formatMoney(postRiseNet)}/mo surplus.`;
  } else {
    headline = `${topLabel} is ${sharePercent}% of your spending. A ${formatMoney(safeStressRise)}/mo rise leaves you ${formatMoney(shortfallMonthly)}/mo short of your savings target.`;
  }

  return {
    topLabel,
    topCategory,
    topMonthly,
    sharePercent,
    stressRiseMonthly: safeStressRise,
    clearsTargetAfterRise,
    shortfallMonthly,
    headline,
    canModel: true
  };
}

/**
 * Aggregates on-target streak count and YTD saved totals from persisted closed-month history.
 */
export function calculateCloseoutMetrics(
  closedMonths: ClosedMonthRecord[] = [],
  currentYear: number = new Date().getFullYear(),
  currentMonthKey?: string
): CloseoutMetrics {
  const safeList = Array.isArray(closedMonths) ? closedMonths : [];
  const parsedYear = Number(currentYear);
  const safeYear = Number.isFinite(parsedYear) ? Math.trunc(parsedYear) : new Date().getFullYear();
  const yearPrefix = `${safeYear}-`;
  const safeCurrentKey = typeof currentMonthKey === 'string' ? currentMonthKey.trim() : '';

  const dedupedByMonth = new Map<string, ClosedMonthRecord>();
  for (const record of safeList) {
    if (!record || typeof record !== 'object' || typeof record.monthKey !== 'string') continue;
    const monthKey = record.monthKey.trim();
    if (!MONTH_KEY_REGEX.test(monthKey)) continue;
    dedupedByMonth.set(monthKey, record);
  }

  let monthsOnTarget = 0;
  let ytdSaved = 0;
  let isCurrentMonthClosed = false;

  for (const [monthKey, record] of dedupedByMonth.entries()) {
    if (record.hitTarget === true) {
      monthsOnTarget += 1;
    }
    if (monthKey.startsWith(yearPrefix)) {
      const saved = Number(record.savedAmount);
      if (Number.isFinite(saved) && saved > 0) {
        ytdSaved += saved;
      }
    }
    if (safeCurrentKey && monthKey === safeCurrentKey) {
      isCurrentMonthClosed = true;
    }
  }

  return {
    monthsOnTarget,
    totalClosedMonths: dedupedByMonth.size,
    ytdSaved,
    isCurrentMonthClosed
  };
}
