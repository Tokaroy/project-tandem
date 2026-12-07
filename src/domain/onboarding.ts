import { calculateHousehold } from './calculator.ts';
import type { AppState, HouseholdCalculationResult, Partner } from './types.ts';
import { formatMoney } from '../utils/formatters.ts';

export interface OnboardingDraft {
  partner1Name: string;
  partner2Name: string;
  partner1Salary: number;
  partner2Salary: number;
  savingsTargetMonthly: number;
}

export interface OnboardingPreviewResult {
  partners: Partner[];
  savingsTargetMonthly: number;
  calculation: HouseholdCalculationResult;
  monthlySurplus: number;
  freeAfterSavings: number;
  combinedUsableMonthly: number;
  totalSuperMonthly: number;
  targetPct: number;
  summaryText: string;
}

/**
 * Generates crisp 2-letter uppercase initials from a partner's display name.
 */
export function derivePartnerInitials(name: string, fallback = 'P1'): string {
  const cleaned = String(name ?? '')
    .trim()
    .replace(/[^a-zA-Z0-9\s-]/g, '');
  if (!cleaned) return fallback;

  const words = cleaned.split(/[\s-]+/).filter(Boolean);
  if (words.length >= 2) {
    return `${words[0][0]}${words[1][0]}`.toUpperCase();
  }
  const single = words[0] ?? '';
  if (single.length >= 2) {
    return single.slice(0, 2).toUpperCase();
  }
  return single.toUpperCase() || fallback;
}

/**
 * Builds a calm, plain-language summary sentence for the Hero Freedom Card and Onboarding Reveal.
 */
export function buildCalmSummaryText(params: {
  netCashflowMonthly: number;
  savingsTargetMonthly: number;
  freeAfterSavings: number;
  expenseCount: number;
}): string {
  const surplus = Number.isFinite(params.netCashflowMonthly) ? params.netCashflowMonthly : 0;
  const target = Number.isFinite(params.savingsTargetMonthly)
    ? Math.max(0, params.savingsTargetMonthly)
    : 0;
  const free = Number.isFinite(params.freeAfterSavings) ? Math.max(0, params.freeAfterSavings) : 0;
  const outgoingNoun =
    params.expenseCount === 1 ? 'regular outgoing' : 'regular outgoings';

  if (surplus < 0) {
    return `Your ${outgoingNoun} currently exceed take-home pay by ${formatMoney(Math.abs(surplus))}/mo. Trim expenses or test a What-If scenario.`;
  }

  if (target === 0) {
    return `Every regular outgoing is covered, leaving ${formatMoney(surplus)}/mo completely unallocated.`;
  }

  if (surplus >= target) {
    if (free > 0) {
      return `All outgoings covered, your ${formatMoney(target)} savings goal funded, and ${formatMoney(free)}/mo left guilt-free.`;
    }
    return `All outgoings covered and your ${formatMoney(target)}/mo savings goal is fully funded.`;
  }

  const gap = Math.max(0, target - surplus);
  return `All outgoings covered with ${formatMoney(surplus)}/mo left — ${formatMoney(gap)}/mo shy of your ${formatMoney(target)} savings goal.`;
}

function sanitizeNonNegative(value: number, fallback = 0): number {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.round(num)) : fallback;
}

/**
 * Purely previews the household financial position for a 60-second onboarding draft.
 */
export function buildOnboardingPreview(
  baseState: AppState,
  draft: OnboardingDraft
): OnboardingPreviewResult {
  const existingP1 = baseState.partners[0];
  const existingP2 = baseState.partners[1];

  const p1Name = draft.partner1Name.trim() || existingP1?.name || 'Alex';
  const p2Name = draft.partner2Name.trim() || existingP2?.name || 'Sam';

  const p1Salary = sanitizeNonNegative(draft.partner1Salary, existingP1?.salary ?? 120000);
  const p2Salary = sanitizeNonNegative(draft.partner2Salary, existingP2?.salary ?? 85000);
  const savingsTargetMonthly = sanitizeNonNegative(
    draft.savingsTargetMonthly,
    baseState.savingsTargetMonthly
  );

  const nextPartners: Partner[] = baseState.partners.map((partner, idx) => {
    if (idx === 0) {
      return {
        ...partner,
        name: p1Name,
        initials: derivePartnerInitials(p1Name, 'P1'),
        salary: p1Salary,
        salaryFrequency: 'annual'
      };
    }
    if (idx === 1) {
      return {
        ...partner,
        name: p2Name,
        initials: derivePartnerInitials(p2Name, 'P2'),
        salary: p2Salary,
        salaryFrequency: 'annual'
      };
    }
    return partner;
  });

  const previewState: AppState = {
    ...baseState,
    partners: nextPartners,
    savingsTargetMonthly,
    scenarioMode: false
  };

  const calculation = calculateHousehold(previewState);
  const baseline = calculation.baseline;
  const monthlySurplus = baseline.netCashflowMonthly || 0;
  const freeAfterSavings = Math.max(0, monthlySurplus - savingsTargetMonthly);
  const targetPct =
    savingsTargetMonthly > 0
      ? Math.max(0, Math.min(100, Math.round((monthlySurplus / savingsTargetMonthly) * 100)))
      : monthlySurplus >= 0
        ? 100
        : 0;

  const summaryText = buildCalmSummaryText({
    netCashflowMonthly: monthlySurplus,
    savingsTargetMonthly,
    freeAfterSavings,
    expenseCount: baseState.expenses.length
  });

  return {
    partners: nextPartners,
    savingsTargetMonthly,
    calculation,
    monthlySurplus,
    freeAfterSavings,
    combinedUsableMonthly: baseline.combinedUsableMonthly || 0,
    totalSuperMonthly: baseline.totalSuperMonthly || 0,
    targetPct,
    summaryText
  };
}
