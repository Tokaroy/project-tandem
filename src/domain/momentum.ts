import type { ActiveTab, ClosedMonthRecord, Partner, ScenarioConfig } from './types.ts';

export type MilestoneId =
  | 'positive_surplus'
  | 'target_funded'
  | 'super_boosted'
  | 'stress_tested'
  | 'first_closeout';

export type MomentumActionTarget = ActiveTab | 'close_month';

export interface ProgressMilestone {
  id: MilestoneId;
  title: string;
  summary: string;
  unlocked: boolean;
  actionLabel: string;
  actionTarget: MomentumActionTarget;
}

export interface HouseholdMomentumInput {
  netCashflowMonthly: number;
  savingsTargetMonthly: number;
  partners?: Partner[];
  scenarios?: ScenarioConfig[];
  closedMonths?: ClosedMonthRecord[];
}

export interface HouseholdMomentumResult {
  milestones: ProgressMilestone[];
  unlockedCount: number;
  totalCount: number;
  progressPct: number;
  levelLabel: string;
  onTargetStreak: number;
  nextMilestone: ProgressMilestone | null;
}

const MONTH_KEY_PATTERN = /^(\d{4})-(0[1-9]|1[0-2])$/;

function parseMonthIndex(monthKey: string): number | null {
  const match = MONTH_KEY_PATTERN.exec(monthKey.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  return year * 12 + (month - 1);
}

/**
 * Computes consecutive calendar months on target ending at the most recent closed month.
 * Deduplicates by monthKey (latest entry wins) and handles year rollovers cleanly.
 */
export function calculateOnTargetStreak(closedMonths: ClosedMonthRecord[] = []): number {
  if (!Array.isArray(closedMonths) || closedMonths.length === 0) {
    return 0;
  }

  const byMonth = new Map<number, ClosedMonthRecord>();
  for (const record of closedMonths) {
    if (!record || typeof record.monthKey !== 'string') continue;
    const idx = parseMonthIndex(record.monthKey);
    if (idx === null) continue;
    byMonth.set(idx, record);
  }

  if (byMonth.size === 0) return 0;

  const sortedIndices = Array.from(byMonth.keys()).sort((a, b) => b - a);
  let streak = 0;
  let expectedIndex = sortedIndices[0];

  for (const idx of sortedIndices) {
    if (idx !== expectedIndex) break;
    const record = byMonth.get(idx);
    if (!record?.hitTarget) break;
    streak += 1;
    expectedIndex -= 1;
  }

  return streak;
}

/**
 * Computes couple progress milestones, editorial momentum level, and next actionable win.
 * Pure function derived from existing household state — zero schema migrations required.
 */
export function calculateHouseholdMomentum({
  netCashflowMonthly,
  savingsTargetMonthly,
  partners = [],
  scenarios = [],
  closedMonths = []
}: HouseholdMomentumInput): HouseholdMomentumResult {
  const safeNet = Number.isFinite(netCashflowMonthly) ? netCashflowMonthly : 0;
  const safeTarget = Number.isFinite(savingsTargetMonthly) ? Math.max(0, savingsTargetMonthly) : 0;

  const hasPositiveSurplus = safeNet > 0;
  const hasFundedTarget = safeTarget > 0 ? safeNet >= safeTarget : safeNet > 0;
  const hasSuperBoost =
    Array.isArray(partners) &&
    partners.some(
      (p) =>
        Number.isFinite(Number(p?.salarySacrificeAmount)) && Number(p.salarySacrificeAmount) > 0
    );
  const hasSavedScenario = Array.isArray(scenarios) && scenarios.length > 0;
  const hasClosedMonth = Array.isArray(closedMonths) && closedMonths.length > 0;

  const milestones: ProgressMilestone[] = [
    {
      id: 'positive_surplus',
      title: 'In the Green',
      summary: 'Finish the month with a positive household cashflow surplus.',
      unlocked: hasPositiveSurplus,
      actionLabel: 'Review spending',
      actionTarget: 'expenses'
    },
    {
      id: 'target_funded',
      title: 'Savings Funded',
      summary: 'Cover 100% of your monthly savings target from post-tax cashflow.',
      unlocked: hasFundedTarget,
      actionLabel: 'Tune target',
      actionTarget: 'overview'
    },
    {
      id: 'super_boosted',
      title: 'Tax-Smart Super',
      summary: 'Boost pre-tax super via salary sacrifice for either partner.',
      unlocked: hasSuperBoost,
      actionLabel: 'Open Super Optimizer',
      actionTarget: 'income'
    },
    {
      id: 'stress_tested',
      title: 'Future-Proofed',
      summary: 'Save a What-If scenario, rate hike shock, or property plan together.',
      unlocked: hasSavedScenario,
      actionLabel: 'Run a What-If',
      actionTarget: 'scenario'
    },
    {
      id: 'first_closeout',
      title: 'Month Closed',
      summary: 'Lock in your first closed month to start tracking your savings streak.',
      unlocked: hasClosedMonth,
      actionLabel: 'Close this month',
      actionTarget: 'close_month'
    }
  ];

  const unlockedCount = milestones.filter((m) => m.unlocked).length;
  const totalCount = milestones.length;
  const progressPct = Math.round((unlockedCount / totalCount) * 100);
  const onTargetStreak = calculateOnTargetStreak(closedMonths);

  let levelLabel = 'Getting Started';
  if (unlockedCount === totalCount) {
    levelLabel = 'Financial Clarity';
  } else if (unlockedCount === 4) {
    levelLabel = 'Strong Stride';
  } else if (unlockedCount >= 2) {
    levelLabel = 'Building Momentum';
  }

  const nextMilestone = milestones.find((m) => !m.unlocked) || null;

  return {
    milestones,
    unlockedCount,
    totalCount,
    progressPct,
    levelLabel,
    onTargetStreak,
    nextMilestone
  };
}
