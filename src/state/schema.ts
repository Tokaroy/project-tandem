import { DEFAULT_APP_STATE } from './defaults.ts';
import { ATO_TAX_CONFIG } from '../config/atoTaxConfig.ts';
import { createScenarioSnapshot, type ScenarioSnapshotInput } from '../domain/scenarios.ts';
import type {
  AppState,
  BackupValidationResult,
  ClosedMonthRecord,
  Expense,
  Partner,
  ScenarioConfig
} from '../domain/types.ts';

export const CURRENT_SCHEMA_VERSION = 2;
export const STORAGE_KEY = 'project_tandem_app_v1';
export const LEGACY_STORAGE_KEY = 'household_clarity_app_v1';

function toNonNegativeNumber(value: unknown, fallback = 0): number {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, num) : fallback;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

function cloneClosedMonths(rawList: unknown): ClosedMonthRecord[] {
  if (!Array.isArray(rawList)) return [];
  const byMonthKey = new Map<string, ClosedMonthRecord>();

  for (const item of rawList) {
    if (!isRecord(item)) continue;
    const monthKey = typeof item.monthKey === 'string' ? item.monthKey.trim() : '';
    if (!MONTH_KEY_REGEX.test(monthKey)) continue;

    const rawNet = Number(item.netCashflowMonthly);
    const netCashflowMonthly = Number.isFinite(rawNet) ? rawNet : 0;
    const savingsTargetMonthly = toNonNegativeNumber(item.savingsTargetMonthly, 0);
    const savedAmount = toNonNegativeNumber(item.savedAmount, 0);
    const closedAt = typeof item.closedAt === 'string' ? item.closedAt : '';

    byMonthKey.set(monthKey, {
      monthKey,
      closedAt,
      netCashflowMonthly,
      savingsTargetMonthly,
      savedAmount,
      hitTarget: Boolean(item.hitTarget)
    });
  }

  return Array.from(byMonthKey.values()).sort((a, b) => a.monthKey.localeCompare(b.monthKey));
}

function clonePartner(rawPartner: unknown, fallback?: Partner): Partner {
  const partner = isRecord(rawPartner) ? rawPartner : {};
  const base: Partner = fallback || {
    id: 'p1',
    name: 'Partner',
    initials: 'P',
    salary: 0,
    salaryFrequency: 'annual',
    superMode: 'rate',
    superRate: ATO_TAX_CONFIG.defaultSuperGuaranteeRate,
    superFixedAmount: 0,
    superFixedFrequency: 'annual',
    hasHecsHelpDebt: false,
    salarySacrificeAmount: 0,
    salarySacrificeFrequency: 'monthly',
    taxDeductionsAnnual: 0,
    extraIncomes: []
  };

  const extraIncomes = Array.isArray(partner.extraIncomes)
    ? partner.extraIncomes.map((rawItem, idx) => {
        const item = isRecord(rawItem) ? rawItem : {};
        return {
          id: typeof item.id === 'string' && item.id ? item.id : `extra_${idx + 1}`,
          label:
            item.label !== undefined && item.label !== null
              ? String(item.label)
              : 'Extra Income',
          amount: toNonNegativeNumber(item.amount, 0),
          frequency: typeof item.frequency === 'string' && item.frequency ? item.frequency : 'monthly'
        };
      })
    : (base.extraIncomes || []).map((item) => ({ ...item }));

  return {
    id: typeof partner.id === 'string' && partner.id ? partner.id : base.id,
    name: partner.name !== undefined && partner.name !== null ? String(partner.name) : base.name,
    initials:
      typeof partner.initials === 'string' && partner.initials
        ? partner.initials
        : base.initials,
    salary: toNonNegativeNumber(partner.salary, toNonNegativeNumber(base.salary, 0)),
    salaryFrequency:
      typeof partner.salaryFrequency === 'string' && partner.salaryFrequency
        ? partner.salaryFrequency
        : base.salaryFrequency || 'annual',
    superMode: partner.superMode === 'fixed' ? 'fixed' : 'rate',
    superRate: toNonNegativeNumber(
      partner.superRate,
      toNonNegativeNumber(base.superRate, ATO_TAX_CONFIG.defaultSuperGuaranteeRate)
    ),
    superFixedAmount: toNonNegativeNumber(
      partner.superFixedAmount,
      toNonNegativeNumber(base.superFixedAmount, 0)
    ),
    superFixedFrequency:
      typeof partner.superFixedFrequency === 'string' && partner.superFixedFrequency
        ? partner.superFixedFrequency
        : base.superFixedFrequency || 'annual',
    hasHecsHelpDebt: Boolean(partner.hasHecsHelpDebt ?? base.hasHecsHelpDebt),
    salarySacrificeAmount: toNonNegativeNumber(
      partner.salarySacrificeAmount,
      toNonNegativeNumber(base.salarySacrificeAmount, 0)
    ),
    salarySacrificeFrequency:
      typeof partner.salarySacrificeFrequency === 'string' && partner.salarySacrificeFrequency
        ? partner.salarySacrificeFrequency
        : base.salarySacrificeFrequency || 'monthly',
    taxDeductionsAnnual: toNonNegativeNumber(
      partner.taxDeductionsAnnual,
      toNonNegativeNumber(base.taxDeductionsAnnual, 0)
    ),
    extraIncomes
  };
}

function cloneExpense(rawExpense: unknown, idx: number): Expense {
  const expense = isRecord(rawExpense) ? rawExpense : {};
  return {
    id: typeof expense.id === 'string' && expense.id ? expense.id : `x_${idx + 1}`,
    label:
      expense.label !== undefined && expense.label !== null
        ? String(expense.label)
        : 'Expense',
    amount: toNonNegativeNumber(expense.amount, 0),
    frequency:
      typeof expense.frequency === 'string' && expense.frequency ? expense.frequency : 'monthly',
    assignedTo:
      typeof expense.assignedTo === 'string' && expense.assignedTo ? expense.assignedTo : 'shared',
    category:
      typeof expense.category === 'string' && expense.category ? expense.category : 'General'
  };
}

export function cloneDefaultAppState(): AppState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    partners: DEFAULT_APP_STATE.partners.map((p) => clonePartner(p, p)),
    expenses: DEFAULT_APP_STATE.expenses.map((e, idx) => cloneExpense(e, idx)),
    savingsTargetMonthly: DEFAULT_APP_STATE.savingsTargetMonthly,
    scenarioMode: Boolean(DEFAULT_APP_STATE.scenarioMode),
    activeScenarioId: DEFAULT_APP_STATE.activeScenarioId,
    scenarios: DEFAULT_APP_STATE.scenarios.map((s) =>
      createScenarioSnapshot(s.name, s, DEFAULT_APP_STATE.savingsTargetMonthly)
    ),
    closedMonths: [],
    onboardingCompleted: Boolean(DEFAULT_APP_STATE.onboardingCompleted)
  };
}

/**
 * Migrates any v1/legacy or partial app state into canonical schemaVersion 2.
 */
export function migrateAndNormalizeAppState(raw: unknown): AppState {
  const defaults = cloneDefaultAppState();
  if (!isRecord(raw)) {
    return defaults;
  }

  const partners = Array.isArray(raw.partners)
    ? raw.partners.map((p, idx) =>
        clonePartner(p, {
          id: `p${idx + 1}`,
          name: `Partner ${idx + 1}`,
          initials: `P${idx + 1}`,
          salary: 0,
          salaryFrequency: 'annual',
          superMode: 'rate',
          superRate: ATO_TAX_CONFIG.defaultSuperGuaranteeRate,
          superFixedAmount: 0,
          superFixedFrequency: 'annual',
          hasHecsHelpDebt: false,
          salarySacrificeAmount: 0,
          salarySacrificeFrequency: 'monthly',
          taxDeductionsAnnual: 0,
          extraIncomes: []
        })
      )
    : defaults.partners;

  const expenses = Array.isArray(raw.expenses)
    ? raw.expenses.map((e, idx) => cloneExpense(e, idx))
    : defaults.expenses;

  const savingsTargetMonthly = toNonNegativeNumber(
    raw.savingsTargetMonthly,
    defaults.savingsTargetMonthly
  );

  let scenarios: ScenarioConfig[];
  if (Array.isArray(raw.scenarios) && raw.scenarios.length > 0) {
    scenarios = raw.scenarios.map((rawScen, idx) => {
      const s = isRecord(rawScen) ? (rawScen as ScenarioSnapshotInput) : {};
      const name = typeof s.name === 'string' && s.name ? s.name : `Scenario ${idx + 1}`;
      const id = typeof s.id === 'string' && s.id ? s.id : `scen-${idx + 1}`;
      return createScenarioSnapshot(name, { ...s, id }, savingsTargetMonthly);
    });
  } else if (isRecord(raw.scenario)) {
    const legacyScen = raw.scenario as ScenarioSnapshotInput;
    const legacyName =
      typeof legacyScen.name === 'string' && legacyScen.name
        ? legacyScen.name
        : 'Migrated Scenario';
    const legacyId =
      typeof legacyScen.id === 'string' && legacyScen.id
        ? legacyScen.id
        : typeof raw.activeScenarioId === 'string' && raw.activeScenarioId
          ? raw.activeScenarioId
          : 'scen-1';
    scenarios = [
      createScenarioSnapshot(
        legacyName,
        {
          ...legacyScen,
          id: legacyId
        },
        savingsTargetMonthly
      )
    ];
  } else {
    scenarios = defaults.scenarios;
  }

  const activeScenarioId =
    typeof raw.activeScenarioId === 'string' &&
    scenarios.some((s) => s.id === raw.activeScenarioId)
      ? raw.activeScenarioId
      : scenarios[0]?.id || null;

  // Existing saved states or backups without an explicit flag default to completed
  // so returning users are never interrupted by first-run onboarding.
  const onboardingCompleted =
    typeof raw.onboardingCompleted === 'boolean' ? raw.onboardingCompleted : true;

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    partners,
    expenses,
    savingsTargetMonthly,
    scenarioMode: Boolean(raw.scenarioMode),
    activeScenarioId,
    scenarios,
    closedMonths: cloneClosedMonths(raw.closedMonths),
    onboardingCompleted
  };
}

/**
 * Validates and migrates an imported JSON backup payload safely.
 */
export function validateBackupPayload(raw: unknown): BackupValidationResult {
  if (!isRecord(raw)) {
    return {
      valid: false,
      error: 'Invalid backup file structure. Missing partners or expenses array.'
    };
  }

  const candidate = raw.state !== undefined ? raw.state : raw;
  if (
    !isRecord(candidate) ||
    !Array.isArray(candidate.partners) ||
    !Array.isArray(candidate.expenses)
  ) {
    return {
      valid: false,
      error: 'Invalid backup file structure. Missing partners or expenses array.'
    };
  }

  return {
    valid: true,
    state: migrateAndNormalizeAppState(candidate)
  };
}
