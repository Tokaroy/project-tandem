import { DEFAULT_APP_STATE } from '../storage/defaults.js';
import { ATO_TAX_CONFIG } from '../config/atoTaxConfig.js';
import { createScenarioSnapshot } from '../domain/scenarios.js';

export const CURRENT_SCHEMA_VERSION = 2;
export const STORAGE_KEY = 'project_tandem_app_v1';
export const LEGACY_STORAGE_KEY = 'household_clarity_app_v1';

function toNonNegativeNumber(value, fallback = 0) {
  if (value === null || value === undefined || value === '') return fallback;
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, num) : fallback;
}

function clonePartner(partner, fallback) {
  const base = fallback || {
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

  const extraIncomes = Array.isArray(partner?.extraIncomes)
    ? partner.extraIncomes.map((item, idx) => ({
        id: item?.id || `extra_${idx + 1}`,
        label: item?.label !== undefined && item?.label !== null ? String(item.label) : 'Extra Income',
        amount: toNonNegativeNumber(item?.amount, 0),
        frequency: item?.frequency || 'monthly'
      }))
    : (base.extraIncomes || []).map((item) => ({ ...item }));

  return {
    id: partner?.id || base.id,
    name: partner?.name !== undefined && partner?.name !== null ? String(partner.name) : base.name,
    initials: partner?.initials || base.initials,
    salary: toNonNegativeNumber(partner?.salary, toNonNegativeNumber(base.salary, 0)),
    salaryFrequency: partner?.salaryFrequency || base.salaryFrequency || 'annual',
    superMode: partner?.superMode === 'fixed' ? 'fixed' : 'rate',
    superRate: toNonNegativeNumber(
      partner?.superRate,
      toNonNegativeNumber(base.superRate, ATO_TAX_CONFIG.defaultSuperGuaranteeRate)
    ),
    superFixedAmount: toNonNegativeNumber(
      partner?.superFixedAmount,
      toNonNegativeNumber(base.superFixedAmount, 0)
    ),
    superFixedFrequency: partner?.superFixedFrequency || base.superFixedFrequency || 'annual',
    hasHecsHelpDebt: Boolean(partner?.hasHecsHelpDebt ?? base.hasHecsHelpDebt),
    salarySacrificeAmount: toNonNegativeNumber(
      partner?.salarySacrificeAmount,
      toNonNegativeNumber(base.salarySacrificeAmount, 0)
    ),
    salarySacrificeFrequency:
      partner?.salarySacrificeFrequency || base.salarySacrificeFrequency || 'monthly',
    taxDeductionsAnnual: toNonNegativeNumber(
      partner?.taxDeductionsAnnual,
      toNonNegativeNumber(base.taxDeductionsAnnual, 0)
    ),
    extraIncomes
  };
}

function cloneExpense(expense, idx) {
  return {
    id: expense?.id || `x_${idx + 1}`,
    label: expense?.label !== undefined && expense?.label !== null ? String(expense.label) : 'Expense',
    amount: toNonNegativeNumber(expense?.amount, 0),
    frequency: expense?.frequency || 'monthly',
    assignedTo: expense?.assignedTo || 'shared',
    category: expense?.category || 'General'
  };
}

export function cloneDefaultAppState() {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    partners: DEFAULT_APP_STATE.partners.map((p) => clonePartner(p, p)),
    expenses: DEFAULT_APP_STATE.expenses.map((e, idx) => cloneExpense(e, idx)),
    savingsTargetMonthly: DEFAULT_APP_STATE.savingsTargetMonthly,
    scenarioMode: Boolean(DEFAULT_APP_STATE.scenarioMode),
    activeScenarioId: DEFAULT_APP_STATE.activeScenarioId,
    scenarios: DEFAULT_APP_STATE.scenarios.map((s) =>
      createScenarioSnapshot(s.name, s, DEFAULT_APP_STATE.savingsTargetMonthly)
    )
  };
}

/**
 * Migrates any v1/legacy or partial app state into canonical schemaVersion 2.
 */
export function migrateAndNormalizeAppState(raw) {
  const defaults = cloneDefaultAppState();
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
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

  let scenarios;
  if (Array.isArray(raw.scenarios) && raw.scenarios.length > 0) {
    scenarios = raw.scenarios.map((s, idx) =>
      createScenarioSnapshot(
        s?.name || `Scenario ${idx + 1}`,
        { ...s, id: s?.id || `scen-${idx + 1}` },
        savingsTargetMonthly
      )
    );
  } else if (raw.scenario && typeof raw.scenario === 'object' && !Array.isArray(raw.scenario)) {
    scenarios = [
      createScenarioSnapshot(
        raw.scenario.name || 'Migrated Scenario',
        {
          ...raw.scenario,
          id: raw.scenario.id || raw.activeScenarioId || 'scen-1'
        },
        savingsTargetMonthly
      )
    ];
  } else {
    scenarios = defaults.scenarios;
  }

  const activeScenarioId = scenarios.some((s) => s.id === raw.activeScenarioId)
    ? raw.activeScenarioId
    : scenarios[0]?.id || null;

  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    partners,
    expenses,
    savingsTargetMonthly,
    scenarioMode: Boolean(raw.scenarioMode),
    activeScenarioId,
    scenarios
  };
}

/**
 * Validates and migrates an imported JSON backup payload safely.
 */
export function validateBackupPayload(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {
      valid: false,
      error: 'Invalid backup file structure. Missing partners or expenses array.'
    };
  }

  const candidate = raw.state !== undefined ? raw.state : raw;
  if (
    !candidate ||
    typeof candidate !== 'object' ||
    Array.isArray(candidate) ||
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
