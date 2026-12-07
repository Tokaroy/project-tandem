import {
  APRA_SERVICEABILITY_BUFFER_PERCENT,
  AUSTRALIAN_STATES,
  DEFAULT_UPFRONT_PURCHASE_COSTS,
  FIRST_HOME_GUARANTEE_MAX_LVR_PERCENT,
  INDICATIVE_LMI_TIERS,
  STANDARD_LVR_NO_LMI_PERCENT,
  STATE_STAMP_DUTY_CONFIGS
} from '../config/stampDutyConfig.ts';
import { annualiseAmount, deannualiseToMonthly } from './calculator.ts';
import { calculateMonthlyMortgageRepayment } from './mortgage.ts';
import type {
  AustralianState,
  Expense,
  FhbConcessionRule,
  PropertyBuyerType,
  PropertyPurchaseInput,
  PropertyPurchasePlanResult,
  PropertyType,
  StampDutyBracket,
  StampDutyInput,
  StampDutyResult,
  StateStampDutyConfig
} from './types.ts';

export const PROPERTY_PRICE_PRESETS = [650_000, 850_000, 1_000_000, 1_250_000] as const;
export const DEPOSIT_PERCENT_PRESETS = [5, 10, 15, 20, 25] as const;

const MAX_PROPERTY_PRICE = 100_000_000;
const MAX_DEPOSIT_PERCENT = 100;
const MAX_SAVED_CASH = 100_000_000;
const MAX_INTEREST_RATE = 30;
const MAX_LOAN_TERM_YEARS = 50;
const MAX_UPFRONT_COSTS = 10_000_000;
const MAX_SAVINGS_TARGET = 10_000_000;

const REPLACED_HOUSING_LABEL_PATTERN = /\b(rent|mortgage|home\s*loan)\b/i;

function parseFiniteNumber(value: unknown, fallback: number): number {
  if (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return fallback;
  }
  const num = Number(value);
  return Number.isFinite(num) ? num : fallback;
}

function clampFiniteNumber(value: unknown, fallback: number, min: number, max: number): number {
  const num = parseFiniteNumber(value, fallback);
  return Math.min(max, Math.max(min, num));
}

function resolveState(state: unknown): AustralianState {
  if (typeof state === 'string' && (AUSTRALIAN_STATES as readonly string[]).includes(state)) {
    return state as AustralianState;
  }
  return 'NSW';
}

function resolveBuyerType(buyerType: unknown): PropertyBuyerType {
  if (buyerType === 'first_home' || buyerType === 'owner_occupier' || buyerType === 'investor') {
    return buyerType;
  }
  return 'first_home';
}

function resolvePropertyType(propertyType: unknown): PropertyType {
  if (propertyType === 'established' || propertyType === 'new_home' || propertyType === 'vacant_land') {
    return propertyType;
  }
  return 'established';
}

function roundUpToUnit(value: number, unit: 1 | 100): number {
  if (value <= 0) return 0;
  return unit === 100 ? Math.ceil(value / 100) * 100 : value;
}

function computeBracketDuty(
  value: number,
  brackets: StampDutyBracket[],
  roundingUnit: 1 | 100,
  minDuty: number
): number {
  if (value <= 0 || brackets.length === 0) return 0;
  const roundedValue = roundUpToUnit(value, roundingUnit);
  const bracket =
    brackets.find((b) => value > b.min && value <= b.max) || brackets[brackets.length - 1];

  const rawDuty =
    bracket.mode === 'total'
      ? (roundedValue / 100) * bracket.ratePer100
      : bracket.baseDuty + (Math.max(0, roundedValue - bracket.min) / 100) * bracket.ratePer100;

  return Math.max(minDuty, rawDuty);
}

function computeStandardDuty(config: StateStampDutyConfig, propertyPrice: number): number {
  if (propertyPrice <= 0) return 0;

  if (config.ntFormula) {
    const { maxValue, quadCoeff, linearCoeff, flatTiers } = config.ntFormula;
    if (propertyPrice <= maxValue) {
      const vThousands = propertyPrice / 1000;
      return quadCoeff * vThousands * vThousands + linearCoeff * vThousands;
    }
    const tier =
      flatTiers.find((t) => propertyPrice > t.min && propertyPrice <= t.max) ||
      flatTiers[flatTiers.length - 1];
    return propertyPrice * (tier.ratePercent / 100);
  }

  return computeBracketDuty(
    propertyPrice,
    config.generalBrackets,
    config.roundingUnit,
    config.minDuty
  );
}

function computeOwnerOccupierDuty(
  config: StateStampDutyConfig,
  propertyPrice: number,
  propertyType: PropertyType,
  generalDuty: number
): number {
  if (propertyPrice <= 0 || !config.ownerOccupierBrackets) return generalDuty;
  if (propertyType === 'vacant_land' && !config.ownerOccupierAppliesToVacantLand) {
    return generalDuty;
  }
  if (config.ownerOccupierMaxValue !== undefined && propertyPrice > config.ownerOccupierMaxValue) {
    return generalDuty;
  }
  const raw = computeBracketDuty(
    propertyPrice,
    config.ownerOccupierBrackets,
    config.roundingUnit,
    config.minDuty
  );
  return Math.min(generalDuty, raw);
}

function computeFhbDuty(
  config: StateStampDutyConfig,
  rule: FhbConcessionRule,
  propertyPrice: number,
  generalDuty: number,
  ownerOccupierDuty: number
): number {
  if (propertyPrice <= 0) return 0;

  switch (rule.mode) {
    case 'full_exempt':
      return 0;

    case 'taper_duties_act': {
      const exemptionCap = rule.exemptionCap ?? 0;
      const concessionCap = rule.concessionCap ?? 0;
      if (propertyPrice <= exemptionCap) return 0;
      if (propertyPrice < concessionCap && concessionCap > exemptionCap) {
        const dutyAtExemption = computeStandardDuty(config, exemptionCap);
        const span = concessionCap - exemptionCap;
        const tapered = generalDuty - ((concessionCap - propertyPrice) / span) * dutyAtExemption;
        return Math.min(generalDuty, Math.max(0, tapered));
      }
      return generalDuty;
    }

    case 'taper_proportional': {
      const exemptionCap = rule.exemptionCap ?? 0;
      const concessionCap = rule.concessionCap ?? 0;
      if (propertyPrice <= exemptionCap) return 0;
      if (propertyPrice < concessionCap && concessionCap > exemptionCap) {
        const span = concessionCap - exemptionCap;
        const tapered = generalDuty * ((propertyPrice - exemptionCap) / span);
        return Math.min(generalDuty, Math.max(0, tapered));
      }
      return generalDuty;
    }

    case 'qld_rebate': {
      const exemptionCap = rule.exemptionCap ?? 0;
      const concessionCap = rule.concessionCap ?? 0;
      const maxRebate = rule.maxRebate ?? 0;
      if (propertyPrice <= exemptionCap) return 0;
      if (propertyPrice < concessionCap && concessionCap > exemptionCap) {
        const span = concessionCap - exemptionCap;
        const rebate = maxRebate * ((concessionCap - propertyPrice) / span);
        return Math.min(ownerOccupierDuty, Math.max(0, ownerOccupierDuty - rebate));
      }
      return ownerOccupierDuty;
    }

    case 'wa_concessional_rate': {
      const exemptionCap = rule.exemptionCap ?? 0;
      const concessionCap = rule.concessionCap ?? 0;
      const ratePer100 = rule.concessionalRatePer100 ?? 0;
      if (propertyPrice <= exemptionCap) return 0;
      if (propertyPrice <= concessionCap) {
        const excessUnits = Math.ceil((propertyPrice - exemptionCap) / 100);
        const concessional = excessUnits * ratePer100;
        return Math.min(generalDuty, Math.max(0, concessional));
      }
      return generalDuty;
    }

    case 'none':
    default:
      return ownerOccupierDuty;
  }
}

/**
 * Calculates Australian state or territory transfer (stamp) duty and FHB/owner-occupier concessions.
 */
export function calculateStampDuty(input: Partial<StampDutyInput> = {}): StampDutyResult {
  const safeInput = input && typeof input === 'object' ? input : {};
  const state = resolveState(safeInput.state);
  const buyerType = resolveBuyerType(safeInput.buyerType);
  const propertyType = resolvePropertyType(safeInput.propertyType);
  const propertyPrice = clampFiniteNumber(safeInput.propertyPrice, 0, 0, MAX_PROPERTY_PRICE);
  const config = STATE_STAMP_DUTY_CONFIGS[state];

  if (propertyPrice <= 0) {
    return {
      state,
      propertyPrice: 0,
      buyerType,
      propertyType,
      generalDuty: 0,
      dutyPayable: 0,
      concessionSavings: 0,
      effectiveDutyRatePercent: 0,
      isFullExemption: false,
      concessionLabel: 'Enter property price',
      informationalNote: null,
      revenueOfficeName: config.revenueOfficeName,
      sourceUrl: config.sourceUrl
    };
  }

  const rawGeneral = computeStandardDuty(config, propertyPrice);
  const generalDuty = Math.max(0, Math.round(rawGeneral));
  const rawOwnerOccupier = computeOwnerOccupierDuty(config, propertyPrice, propertyType, rawGeneral);

  let rawPayable = rawGeneral;
  const fhbRule = config.fhbRules[propertyType];

  if (buyerType === 'first_home') {
    rawPayable = computeFhbDuty(config, fhbRule, propertyPrice, rawGeneral, rawOwnerOccupier);
  } else if (buyerType === 'owner_occupier') {
    rawPayable = rawOwnerOccupier;
  }

  const dutyPayable = Math.min(generalDuty, Math.max(0, Math.round(rawPayable)));
  const concessionSavings = Math.max(0, generalDuty - dutyPayable);
  const effectiveDutyRatePercent = propertyPrice > 0 ? (dutyPayable / propertyPrice) * 100 : 0;
  const isFullExemption = propertyPrice > 0 && dutyPayable === 0;

  let concessionLabel = 'Standard Transfer Duty';
  if (buyerType === 'investor') {
    concessionLabel = 'Standard Transfer Duty (Investor)';
  } else if (buyerType === 'first_home') {
    if (fhbRule.mode !== 'none' && (isFullExemption || concessionSavings > 0)) {
      concessionLabel = fhbRule.label;
    } else if (concessionSavings > 0 && config.ownerOccupierLabel) {
      concessionLabel = config.ownerOccupierLabel;
    } else if (fhbRule.mode === 'none') {
      concessionLabel = fhbRule.label;
    }
  } else if (concessionSavings > 0 && config.ownerOccupierLabel) {
    concessionLabel = config.ownerOccupierLabel;
  }

  const informationalNote = buyerType === 'first_home' && fhbRule.note ? fhbRule.note : null;

  return {
    state,
    propertyPrice,
    buyerType,
    propertyType,
    generalDuty,
    dutyPayable,
    concessionSavings,
    effectiveDutyRatePercent,
    isFullExemption,
    concessionLabel,
    informationalNote,
    revenueOfficeName: config.revenueOfficeName,
    sourceUrl: config.sourceUrl
  };
}

/**
 * Estimates indicative Lender's Mortgage Insurance (LMI) when LVR exceeds 80%.
 */
export function estimateIndicativeLmi(
  baseLoanAmount: number,
  propertyPrice: number,
  waiveViaFirstHomeGuarantee = false
): number {
  const safePrice = clampFiniteNumber(propertyPrice, 0, 0, MAX_PROPERTY_PRICE);
  const safeLoan = clampFiniteNumber(baseLoanAmount, 0, 0, MAX_PROPERTY_PRICE);
  if (safePrice <= 0 || safeLoan <= 0) return 0;

  const lvrPercent = (safeLoan / safePrice) * 100;
  if (lvrPercent <= STANDARD_LVR_NO_LMI_PERCENT) return 0;
  if (waiveViaFirstHomeGuarantee && lvrPercent <= FIRST_HOME_GUARANTEE_MAX_LVR_PERCENT) return 0;

  const tier =
    INDICATIVE_LMI_TIERS.find((t) => lvrPercent <= t.maxLvrPercent) ||
    INDICATIVE_LMI_TIERS[INDICATIVE_LMI_TIERS.length - 1];

  return Math.max(0, Math.round(safeLoan * (tier.ratePercentOfLoan / 100)));
}

function isReplacedHousingExpense(expense: Expense): boolean {
  return (
    expense?.category === 'Housing' &&
    typeof expense?.label === 'string' &&
    REPLACED_HOUSING_LABEL_PATTERN.test(expense.label)
  );
}

/**
 * Sums baseline monthly Housing expenses that represent existing rent or mortgage repayments
 * (while preserving utilities, council rates, and strata/internet lines).
 */
export function calculateReplacedHousingMonthly(expenses: Expense[] | null | undefined): number {
  if (!Array.isArray(expenses) || expenses.length === 0) return 0;
  return expenses.reduce((sum, exp) => {
    if (!exp || typeof exp !== 'object' || !isReplacedHousingExpense(exp)) {
      return sum;
    }
    const monthly = deannualiseToMonthly(annualiseAmount(exp.amount, exp.frequency));
    return sum + (Number.isFinite(monthly) ? Math.max(0, monthly) : 0);
  }, 0);
}

/**
 * Builds the scenario expenses array for applying a property purchase to What-If Scenarios.
 * Owner-occupiers & first home buyers replace existing rent/mortgage; investors add the new mortgage.
 */
export function buildPropertyScenarioExpenses(
  baselineExpenses: Expense[] | null | undefined,
  monthlyRepayment: number,
  buyerType: PropertyBuyerType,
  expenseLabel: string
): Expense[] {
  const safeExpenses = Array.isArray(baselineExpenses)
    ? baselineExpenses.filter((exp): exp is Expense => Boolean(exp && typeof exp === 'object'))
    : [];
  const cleanMonthly = Math.max(0, Math.round(clampFiniteNumber(monthlyRepayment, 0, 0, MAX_PROPERTY_PRICE)));
  const resolvedBuyer = resolveBuyerType(buyerType);
  const kept =
    resolvedBuyer === 'investor'
      ? safeExpenses
      : safeExpenses.filter((exp) => !isReplacedHousingExpense(exp));

  const trimmedLabel =
    typeof expenseLabel === 'string' && expenseLabel.trim() ? expenseLabel.trim() : 'New Mortgage (P&I)';

  return [
    ...kept,
    {
      id: `prop_mortgage_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: trimmedLabel,
      amount: cleanMonthly,
      frequency: 'monthly',
      assignedTo: 'shared',
      category: 'Housing'
    }
  ];
}

/**
 * Computes full Australian property purchase upfront cash, stamp duty, LVR/LMI,
 * repayment, APRA +3.0% serviceability stress, and household cashflow impact.
 */
export function calculatePropertyPurchasePlan(
  input: Partial<PropertyPurchaseInput> = {}
): PropertyPurchasePlanResult {
  const safeInput = input && typeof input === 'object' ? input : {};
  const state = resolveState(safeInput.state);
  const buyerType = resolveBuyerType(safeInput.buyerType);
  const propertyType = resolvePropertyType(safeInput.propertyType);
  const propertyPrice = clampFiniteNumber(safeInput.propertyPrice, 850_000, 0, MAX_PROPERTY_PRICE);
  const depositPercent = clampFiniteNumber(safeInput.depositPercent, 20, 0, MAX_DEPOSIT_PERCENT);
  const cashSaved = clampFiniteNumber(safeInput.cashSaved, 150_000, 0, MAX_SAVED_CASH);
  const interestRatePercent = clampFiniteNumber(safeInput.interestRatePercent, 6.25, 0, MAX_INTEREST_RATE);
  const loanTermYears = clampFiniteNumber(safeInput.loanTermYears, 30, 1, MAX_LOAN_TERM_YEARS);
  const upfrontPurchaseCosts = clampFiniteNumber(
    safeInput.upfrontPurchaseCosts,
    DEFAULT_UPFRONT_PURCHASE_COSTS,
    0,
    MAX_UPFRONT_COSTS
  );
  const baselineNetCashflowMonthly = parseFiniteNumber(safeInput.baselineNetCashflowMonthly, 0);
  const savingsTargetMonthly = clampFiniteNumber(
    safeInput.savingsTargetMonthly,
    0,
    0,
    MAX_SAVINGS_TARGET
  );

  const stampDuty = calculateStampDuty({
    state,
    propertyPrice,
    buyerType,
    propertyType
  });

  const depositAmount = Math.round(propertyPrice * (depositPercent / 100));
  const baseLoanAmount = Math.max(0, propertyPrice - depositAmount);
  const lvrPercent = propertyPrice > 0 ? (baseLoanAmount / propertyPrice) * 100 : 0;
  const exceedsMaxLvr = lvrPercent > FIRST_HOME_GUARANTEE_MAX_LVR_PERCENT;

  const eligibleForGuarantee =
    buyerType === 'first_home' &&
    Boolean(safeInput.useFirstHomeGuarantee) &&
    lvrPercent > STANDARD_LVR_NO_LMI_PERCENT &&
    !exceedsMaxLvr;

  const estimatedLmi = estimateIndicativeLmi(baseLoanAmount, propertyPrice, eligibleForGuarantee);
  const lmiWaived =
    buyerType === 'first_home' &&
    lvrPercent > STANDARD_LVR_NO_LMI_PERCENT &&
    eligibleForGuarantee &&
    estimatedLmi === 0;
  const totalLoanAmount = baseLoanAmount + estimatedLmi;

  const totalUpfrontCashNeeded = depositAmount + stampDuty.dutyPayable + Math.round(upfrontPurchaseCosts);
  const cashGap = Math.max(0, totalUpfrontCashNeeded - cashSaved);
  const cashBufferRemaining = Math.max(0, cashSaved - totalUpfrontCashNeeded);
  const rawMonthsToSaveGap =
    cashGap > 0 && baselineNetCashflowMonthly > 0
      ? Math.ceil(cashGap / baselineNetCashflowMonthly)
      : null;
  const monthsToSaveGap =
    cashGap === 0 ? 0 : rawMonthsToSaveGap !== null && Number.isFinite(rawMonthsToSaveGap) ? rawMonthsToSaveGap : null;

  const monthlyRepayment = calculateMonthlyMortgageRepayment(
    totalLoanAmount,
    interestRatePercent,
    loanTermYears
  );
  const apraStressedRatePercent = interestRatePercent + APRA_SERVICEABILITY_BUFFER_PERCENT;
  const apraStressedMonthlyRepayment = calculateMonthlyMortgageRepayment(
    totalLoanAmount,
    apraStressedRatePercent,
    loanTermYears
  );

  const replacedHousingMonthly =
    buyerType === 'investor' ? 0 : calculateReplacedHousingMonthly(safeInput.baselineExpenses);

  const monthlyHousingDelta = monthlyRepayment - replacedHousingMonthly;
  const projectedNetCashflowMonthly = baselineNetCashflowMonthly - monthlyHousingDelta;
  const apraStressedNetCashflowMonthly =
    baselineNetCashflowMonthly - (apraStressedMonthlyRepayment - replacedHousingMonthly);
  const clearsSavingsTarget = projectedNetCashflowMonthly >= savingsTargetMonthly;
  const shortfallMonthly = Math.max(0, savingsTargetMonthly - projectedNetCashflowMonthly);

  return {
    state,
    buyerType,
    propertyType,
    propertyPrice,
    depositPercent,
    depositAmount,
    baseLoanAmount,
    lvrPercent,
    estimatedLmi,
    lmiWaived,
    exceedsMaxLvr,
    totalLoanAmount,
    stampDuty,
    upfrontPurchaseCosts: Math.round(upfrontPurchaseCosts),
    totalUpfrontCashNeeded,
    cashSaved,
    cashGap,
    cashBufferRemaining,
    monthsToSaveGap,
    interestRatePercent,
    loanTermYears,
    monthlyRepayment,
    apraStressedRatePercent,
    apraStressedMonthlyRepayment,
    replacedHousingMonthly,
    monthlyHousingDelta,
    projectedNetCashflowMonthly,
    apraStressedNetCashflowMonthly,
    clearsSavingsTarget,
    shortfallMonthly
  };
}
