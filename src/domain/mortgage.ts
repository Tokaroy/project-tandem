import type {
  MortgageStressInput,
  MortgageStressLadderPoint,
  MortgageStressResult
} from './types.ts';

export const MORTGAGE_HIKE_STEPS = [0.25, 0.5, 1.0, 1.5, 2.0, 2.5, 3.0] as const;

const MAX_LOAN_BALANCE = 100_000_000;
const MAX_BASE_RATE_PERCENT = 30;
const MAX_HIKE_RATE_PERCENT = 10;
const MAX_TOTAL_RATE_PERCENT = MAX_BASE_RATE_PERCENT + MAX_HIKE_RATE_PERCENT;
const MAX_TERM_YEARS = 50;
const MAX_SAVINGS_TARGET = 10_000_000;

function clampFiniteNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (
    value === null ||
    value === undefined ||
    typeof value === 'boolean' ||
    (typeof value === 'string' && value.trim() === '')
  ) {
    return fallback;
  }
  const num = Number(value);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

/**
 * Calculates monthly Principal & Interest (P&I) mortgage repayment using standard Australian compounding.
 */
export function calculateMonthlyMortgageRepayment(
  loanBalance: number,
  annualRatePercent: number,
  remainingYears: number
): number {
  const safeBalance = clampFiniteNumber(loanBalance, 0, 0, MAX_LOAN_BALANCE);
  const safeRate = clampFiniteNumber(annualRatePercent, 0, 0, MAX_TOTAL_RATE_PERCENT);
  const safeYears = clampFiniteNumber(remainingYears, 0, 0, MAX_TERM_YEARS);

  if (safeBalance <= 0 || safeYears <= 0) {
    return 0;
  }

  const totalMonths = safeYears * 12;
  if (safeRate <= 0) {
    const zeroRateRepayment = safeBalance / totalMonths;
    return Number.isFinite(zeroRateRepayment) ? zeroRateRepayment : 0;
  }

  const monthlyRate = safeRate / 100 / 12;
  const factor = Math.pow(1 + monthlyRate, totalMonths);
  if (factor <= 1) {
    const fallbackRepayment = safeBalance / totalMonths;
    return Number.isFinite(fallbackRepayment) ? fallbackRepayment : 0;
  }
  if (!Number.isFinite(factor)) {
    return safeBalance * monthlyRate;
  }

  const repayment = safeBalance * ((monthlyRate * factor) / (factor - 1));
  return Number.isFinite(repayment) ? repayment : 0;
}

/**
 * Calculates repayment shock and household buffer impact for an interest rate rise (+0.25% to +3.0%+).
 */
export function calculateMortgageRateStress(
  input: Partial<MortgageStressInput> = {}
): MortgageStressResult {
  const safeInput = input && typeof input === 'object' ? input : {};
  const loanBalance = clampFiniteNumber(safeInput.loanBalance, 650000, 0, MAX_LOAN_BALANCE);
  const currentRatePercent = clampFiniteNumber(
    safeInput.currentRatePercent,
    6.25,
    0,
    MAX_BASE_RATE_PERCENT
  );
  const rateHikePercent = clampFiniteNumber(
    safeInput.rateHikePercent,
    1.0,
    0,
    MAX_HIKE_RATE_PERCENT
  );
  const remainingYears = clampFiniteNumber(safeInput.remainingYears, 25, 0, MAX_TERM_YEARS);
  const rawNet = Number(safeInput.baselineNetCashflowMonthly);
  const baselineNetCashflowMonthly = Number.isFinite(rawNet) ? rawNet : 0;
  const savingsTargetMonthly = clampFiniteNumber(
    safeInput.savingsTargetMonthly,
    0,
    0,
    MAX_SAVINGS_TARGET
  );

  const stressedRatePercent = currentRatePercent + rateHikePercent;
  const baseMonthlyRepayment = calculateMonthlyMortgageRepayment(
    loanBalance,
    currentRatePercent,
    remainingYears
  );
  const stressedMonthlyRepayment = calculateMonthlyMortgageRepayment(
    loanBalance,
    stressedRatePercent,
    remainingYears
  );
  const monthlyIncrease = Math.max(0, stressedMonthlyRepayment - baseMonthlyRepayment);
  const annualIncrease = monthlyIncrease * 12;
  const stressedNetCashflowMonthly = baselineNetCashflowMonthly - monthlyIncrease;
  const clearsSavingsTarget = stressedNetCashflowMonthly >= savingsTargetMonthly;
  const shortfallMonthly = Math.max(0, savingsTargetMonthly - stressedNetCashflowMonthly);

  return {
    loanBalance,
    currentRatePercent,
    rateHikePercent,
    stressedRatePercent,
    remainingYears,
    baseMonthlyRepayment,
    stressedMonthlyRepayment,
    monthlyIncrease,
    annualIncrease,
    stressedNetCashflowMonthly,
    clearsSavingsTarget,
    shortfallMonthly
  };
}

/**
 * Generates a full stress-test ladder across standard RBA/lender rate hike increments.
 */
export function buildMortgageStressLadder(
  input: Omit<Partial<MortgageStressInput>, 'rateHikePercent'> = {},
  steps: readonly number[] = MORTGAGE_HIKE_STEPS
): MortgageStressLadderPoint[] {
  const safeSteps = Array.isArray(steps) && steps.length > 0 ? steps : MORTGAGE_HIKE_STEPS;
  return safeSteps.map((step) => {
    const res = calculateMortgageRateStress({
      ...input,
      rateHikePercent: step
    });
    return {
      rateHikePercent: res.rateHikePercent,
      stressedRatePercent: res.stressedRatePercent,
      monthlyIncrease: res.monthlyIncrease,
      stressedNetCashflowMonthly: res.stressedNetCashflowMonthly,
      clearsSavingsTarget: res.clearsSavingsTarget
    };
  });
}
