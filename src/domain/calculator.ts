import { ATO_TAX_CONFIG } from '../config/atoTaxConfig.ts';
import { resolveActiveScenario } from './scenarios.ts';
import type {
  CalculatedScenarioEntry,
  ExpenseInput,
  HecsRepaymentResult,
  HouseholdCalculationResult,
  HouseholdSnapshot,
  LegacyAppStateInput,
  Partner,
  PartnerPosition,
  ScenarioConfig,
  ScenarioConfigInput,
  ScenarioDeltas,
  TaxAndLevyResult
} from './types.ts';

/**
 * Normalises an amount with a given frequency to an annual figure.
 */
export function annualiseAmount(
  amount: number | string | null | undefined,
  frequency = 'annual'
): number {
  const raw = Number(amount);
  const num = Number.isFinite(raw) ? raw : 0;
  switch (frequency) {
    case 'weekly':
      return num * 52;
    case 'fortnightly':
      return num * 26;
    case 'monthly':
      return num * 12;
    case 'annual':
    default:
      return num;
  }
}

/**
 * Converts an annual figure to a monthly figure.
 */
export function deannualiseToMonthly(annualAmount: number | string | null | undefined): number {
  const raw = Number(annualAmount);
  const num = Number.isFinite(raw) ? raw : 0;
  return num / 12;
}

/**
 * Calculates ATO Tax and Medicare Levy for a given annual taxable income.
 */
export function calculateTaxAndLevy(
  taxableIncomeAnnual: number | string | null | undefined
): TaxAndLevyResult {
  const rawIncome = Number(taxableIncomeAnnual);
  const income = Number.isFinite(rawIncome) ? Math.max(0, rawIncome) : 0;

  if (income <= 0) {
    return {
      incomeTax: 0,
      medicareLevy: 0,
      totalTaxAndLevy: 0,
      effectiveTaxRate: 0
    };
  }

  const bracket =
    ATO_TAX_CONFIG.taxBrackets.find((b) => income > b.min && income <= b.max) ||
    ATO_TAX_CONFIG.taxBrackets[ATO_TAX_CONFIG.taxBrackets.length - 1];

  const excess = income - bracket.min;
  const incomeTax = bracket.baseTax + excess * bracket.rate;

  const medicareLevy = income * ATO_TAX_CONFIG.medicareLevyRate;
  const totalTaxAndLevy = incomeTax + medicareLevy;
  const effectiveTaxRate = income > 0 ? (totalTaxAndLevy / income) * 100 : 0;

  return {
    incomeTax,
    medicareLevy,
    totalTaxAndLevy,
    effectiveTaxRate
  };
}

/**
 * Calculates ATO HECS/HELP Compulsory Repayment based on total repayment income.
 */
export function calculateHecsHelpRepayment(
  repaymentIncomeAnnual: number | string | null | undefined
): HecsRepaymentResult {
  const rawIncome = Number(repaymentIncomeAnnual);
  const income = Number.isFinite(rawIncome) ? Math.max(0, rawIncome) : 0;
  const brackets = ATO_TAX_CONFIG.hecsHelpBrackets;
  if (!brackets || brackets.length === 0 || income <= brackets[0].max) {
    return { repaymentAnnual: 0, ratePercent: 0, marginalRatePercent: 0 };
  }

  const bracket =
    brackets.find((b) => income > b.min && income <= b.max) ||
    brackets[brackets.length - 1];

  const rawRepayment =
    bracket.mode === 'total'
      ? income * bracket.rate
      : bracket.baseRepayment + (income - bracket.min) * bracket.rate;

  const repaymentAnnual = Math.max(0, rawRepayment);
  const ratePercent = income > 0 ? (repaymentAnnual / income) * 100 : 0;
  const marginalRatePercent = bracket.rate * 100;

  return {
    repaymentAnnual,
    ratePercent,
    marginalRatePercent
  };
}

/**
 * Calculates complete financial breakdown for an individual partner.
 */
export function calculatePartnerPosition(
  partner: Partial<Partner> | null | undefined,
  salaryOverride: number | string | null = null,
  salaryPercentOverride = 100
): PartnerPosition | null {
  if (!partner) return null;

  let primarySalaryAnnual = annualiseAmount(partner.salary, partner.salaryFrequency || 'annual');

  if (salaryOverride !== null && salaryOverride !== undefined && salaryOverride !== '') {
    primarySalaryAnnual = annualiseAmount(salaryOverride, partner.salaryFrequency || 'annual');
  } else if (salaryPercentOverride !== undefined && salaryPercentOverride !== 100) {
    const rawPct = Number(salaryPercentOverride);
    const pct = Number.isFinite(rawPct) ? Math.max(0, rawPct) : 100;
    primarySalaryAnnual = primarySalaryAnnual * (pct / 100);
  }

  primarySalaryAnnual = Math.max(0, primarySalaryAnnual);

  let extraIncomesAnnual = 0;
  const extraIncomesList = partner.extraIncomes || [];
  extraIncomesList.forEach((item) => {
    extraIncomesAnnual += annualiseAmount(item.amount, item.frequency);
  });

  const salarySacrificeAnnual = Math.max(
    0,
    annualiseAmount(partner.salarySacrificeAmount || 0, partner.salarySacrificeFrequency || 'monthly')
  );
  const rawDeductions = Number(partner.taxDeductionsAnnual);
  const taxDeductionsAnnual = Number.isFinite(rawDeductions) ? Math.max(0, rawDeductions) : 0;
  const hasHecsHelpDebt = Boolean(partner.hasHecsHelpDebt);

  let superGuaranteeAnnual = 0;
  if (partner.superMode === 'fixed') {
    superGuaranteeAnnual = annualiseAmount(
      partner.superFixedAmount || 0,
      partner.superFixedFrequency || 'annual'
    );
  } else {
    const rawRate = Number(partner.superRate);
    const rate =
      Number.isFinite(rawRate) && rawRate > 0 ? rawRate : ATO_TAX_CONFIG.defaultSuperGuaranteeRate;
    superGuaranteeAnnual = primarySalaryAnnual * (rate / 100);
  }

  const superSacrificeNetAnnual =
    salarySacrificeAnnual * (1 - ATO_TAX_CONFIG.superConcessionalTaxRate);
  const totalSuperAnnual = superGuaranteeAnnual + superSacrificeNetAnnual;

  const grossIncomeAnnual = primarySalaryAnnual + extraIncomesAnnual;
  const taxableIncomeAnnual = Math.max(
    0,
    grossIncomeAnnual - salarySacrificeAnnual - taxDeductionsAnnual
  );

  const taxDetails = calculateTaxAndLevy(taxableIncomeAnnual);

  // ATO Repayment Income = Taxable Income + Reportable Super Contributions (salary sacrifice)
  const hecsRepaymentIncomeAnnual = Math.max(0, taxableIncomeAnnual + salarySacrificeAnnual);
  const hecsDetails = hasHecsHelpDebt
    ? calculateHecsHelpRepayment(hecsRepaymentIncomeAnnual)
    : { repaymentAnnual: 0, ratePercent: 0, marginalRatePercent: 0 };

  const totalDeductedOutflowsAnnual =
    taxDetails.totalTaxAndLevy + hecsDetails.repaymentAnnual + salarySacrificeAnnual;
  const spendableIncomeAnnual = Math.max(0, grossIncomeAnnual - totalDeductedOutflowsAnnual);

  return {
    id: partner.id || 'partner',
    name: partner.name || 'Partner',
    initials: partner.initials || 'P',
    primarySalaryAnnual,
    primarySalaryMonthly: deannualiseToMonthly(primarySalaryAnnual),
    superAnnual: totalSuperAnnual,
    superMonthly: deannualiseToMonthly(totalSuperAnnual),
    superGuaranteeAnnual,
    superGuaranteeMonthly: deannualiseToMonthly(superGuaranteeAnnual),
    salarySacrificeAnnual,
    salarySacrificeMonthly: deannualiseToMonthly(salarySacrificeAnnual),
    taxDeductionsAnnual,
    taxDeductionsMonthly: deannualiseToMonthly(taxDeductionsAnnual),
    hasHecsHelpDebt,
    hecsRepaymentAnnual: hecsDetails.repaymentAnnual,
    hecsRepaymentMonthly: deannualiseToMonthly(hecsDetails.repaymentAnnual),
    hecsRatePercent: hecsDetails.ratePercent,
    extraIncomesAnnual,
    extraIncomesMonthly: deannualiseToMonthly(extraIncomesAnnual),
    taxableIncomeAnnual,
    taxableIncomeMonthly: deannualiseToMonthly(taxableIncomeAnnual),
    totalTaxAnnual: taxDetails.totalTaxAndLevy,
    totalTaxMonthly: deannualiseToMonthly(taxDetails.totalTaxAndLevy),
    incomeTaxAnnual: taxDetails.incomeTax,
    medicareLevyAnnual: taxDetails.medicareLevy,
    effectiveTaxRate: taxDetails.effectiveTaxRate,
    spendableIncomeAnnual,
    spendableIncomeMonthly: deannualiseToMonthly(spendableIncomeAnnual)
  };
}

function sumMonthlyExpensesByOwner(expenseList: ExpenseInput[]) {
  let totalMonthly = 0;
  let p1Monthly = 0;
  let p2Monthly = 0;
  let sharedMonthly = 0;

  expenseList.forEach((exp) => {
    const rawMonthly = deannualiseToMonthly(annualiseAmount(exp?.amount, exp?.frequency));
    const monthlyAmt = Number.isFinite(rawMonthly) ? Math.max(0, rawMonthly) : 0;
    totalMonthly += monthlyAmt;

    if (exp?.assignedTo === 'p1') {
      p1Monthly += monthlyAmt;
    } else if (exp?.assignedTo === 'p2') {
      p2Monthly += monthlyAmt;
    } else {
      sharedMonthly += monthlyAmt;
    }
  });

  return { totalMonthly, p1Monthly, p2Monthly, sharedMonthly };
}

/**
 * Calculates complete Household position (Baseline and optional Scenario).
 */
export function calculateHousehold(state: LegacyAppStateInput = {}): HouseholdCalculationResult {
  const safeState = state && typeof state === 'object' ? state : {};
  const {
    partners = [],
    expenses = [],
    savingsTargetMonthly = 0,
    scenario = null
  } = safeState;

  const p1Baseline = calculatePartnerPosition(partners[0]);
  const p2Baseline = calculatePartnerPosition(partners[1]);

  const baselineCombinedUsableMonthly =
    (p1Baseline?.spendableIncomeMonthly || 0) + (p2Baseline?.spendableIncomeMonthly || 0);
  const baselineCombinedUsableAnnual = baselineCombinedUsableMonthly * 12;
  const baselineTotalSuperMonthly =
    (p1Baseline?.superMonthly || 0) + (p2Baseline?.superMonthly || 0);

  const baselineExp = sumMonthlyExpensesByOwner(expenses);
  const baselineNetCashflowMonthly = baselineCombinedUsableMonthly - baselineExp.totalMonthly;
  const baselineNetAfterSavingsMonthly =
    baselineNetCashflowMonthly - (Number(savingsTargetMonthly) || 0);

  const baselineP1NetMonthly =
    (p1Baseline?.spendableIncomeMonthly || 0) -
    baselineExp.p1Monthly -
    baselineExp.sharedMonthly / 2;
  const baselineP2NetMonthly =
    (p2Baseline?.spendableIncomeMonthly || 0) -
    baselineExp.p2Monthly -
    baselineExp.sharedMonthly / 2;

  const baselineResult: HouseholdSnapshot = {
    p1: p1Baseline,
    p2: p2Baseline,
    combinedUsableMonthly: baselineCombinedUsableMonthly,
    combinedUsableAnnual: baselineCombinedUsableAnnual,
    totalSuperMonthly: baselineTotalSuperMonthly,
    totalExpensesMonthly: baselineExp.totalMonthly,
    p1ExpensesMonthly: baselineExp.p1Monthly,
    p2ExpensesMonthly: baselineExp.p2Monthly,
    sharedExpensesMonthly: baselineExp.sharedMonthly,
    netCashflowMonthly: baselineNetCashflowMonthly,
    netAfterSavingsMonthly: baselineNetAfterSavingsMonthly,
    p1NetMonthly: baselineP1NetMonthly,
    p2NetMonthly: baselineP2NetMonthly
  };

  const normalizeScenario = (raw: ScenarioConfigInput, idx = 0): ScenarioConfig => ({
    id: raw.id || `legacy-scen-${idx + 1}`,
    name: raw.name || `Scenario ${idx + 1}`,
    presetKey: raw.presetKey || 'custom',
    incomeOverrides: {
      p1: {
        salary: raw.incomeOverrides?.p1?.salary ?? null,
        salaryPercent: raw.incomeOverrides?.p1?.salaryPercent ?? 100
      },
      p2: {
        salary: raw.incomeOverrides?.p2?.salary ?? null,
        salaryPercent: raw.incomeOverrides?.p2?.salaryPercent ?? 100
      }
    },
    expensesOverride: Array.isArray(raw.expensesOverride)
      ? (raw.expensesOverride as ScenarioConfig['expensesOverride'])
      : null,
    savingsTargetMonthly:
      raw.savingsTargetMonthly ?? (Number(savingsTargetMonthly) || 0)
  });

  const scenariosList: ScenarioConfig[] =
    safeState.scenarios && safeState.scenarios.length > 0
      ? safeState.scenarios.map((s, idx) => normalizeScenario(s, idx))
      : scenario
        ? [normalizeScenario({ ...scenario, id: scenario.id || 'legacy-scen' }, 0)]
        : [];

  const resolvedActive = resolveActiveScenario(safeState);
  const activeScenarioId = resolvedActive?.id || scenariosList[0]?.id || null;

  const computeScenarioData = (
    scen: ScenarioConfig
  ): { result: HouseholdSnapshot; deltas: ScenarioDeltas } => {
    const scenarioIncomeOverrides = scen.incomeOverrides || {};

    const p1Scenario = calculatePartnerPosition(
      partners[0],
      scenarioIncomeOverrides.p1?.salary,
      scenarioIncomeOverrides.p1?.salaryPercent
    );
    const p2Scenario = calculatePartnerPosition(
      partners[1],
      scenarioIncomeOverrides.p2?.salary,
      scenarioIncomeOverrides.p2?.salaryPercent
    );

    const scenarioCombinedUsableMonthly =
      (p1Scenario?.spendableIncomeMonthly || 0) + (p2Scenario?.spendableIncomeMonthly || 0);
    const scenarioCombinedUsableAnnual = scenarioCombinedUsableMonthly * 12;
    const scenarioTotalSuperMonthly =
      (p1Scenario?.superMonthly || 0) + (p2Scenario?.superMonthly || 0);

    const scenarioExpenseList = Array.isArray(scen.expensesOverride)
      ? scen.expensesOverride
      : expenses;
    const scenarioExp = sumMonthlyExpensesByOwner(scenarioExpenseList);

    const rawScenarioTarget =
      scen.savingsTargetMonthly !== undefined && scen.savingsTargetMonthly !== null
        ? Number(scen.savingsTargetMonthly)
        : Number(savingsTargetMonthly);
    const scenarioSavingsTargetMonthly = Number.isFinite(rawScenarioTarget)
      ? Math.max(0, rawScenarioTarget)
      : 0;

    const scenarioNetCashflowMonthly = scenarioCombinedUsableMonthly - scenarioExp.totalMonthly;
    const scenarioNetAfterSavingsMonthly =
      scenarioNetCashflowMonthly - scenarioSavingsTargetMonthly;

    const scenarioP1NetMonthly =
      (p1Scenario?.spendableIncomeMonthly || 0) -
      scenarioExp.p1Monthly -
      scenarioExp.sharedMonthly / 2;
    const scenarioP2NetMonthly =
      (p2Scenario?.spendableIncomeMonthly || 0) -
      scenarioExp.p2Monthly -
      scenarioExp.sharedMonthly / 2;

    const result: HouseholdSnapshot = {
      id: scen.id,
      name: scen.name || 'Scenario',
      presetKey: scen.presetKey || 'custom',
      p1: p1Scenario,
      p2: p2Scenario,
      combinedUsableMonthly: scenarioCombinedUsableMonthly,
      combinedUsableAnnual: scenarioCombinedUsableAnnual,
      totalSuperMonthly: scenarioTotalSuperMonthly,
      totalExpensesMonthly: scenarioExp.totalMonthly,
      p1ExpensesMonthly: scenarioExp.p1Monthly,
      p2ExpensesMonthly: scenarioExp.p2Monthly,
      sharedExpensesMonthly: scenarioExp.sharedMonthly,
      netCashflowMonthly: scenarioNetCashflowMonthly,
      netAfterSavingsMonthly: scenarioNetAfterSavingsMonthly,
      p1NetMonthly: scenarioP1NetMonthly,
      p2NetMonthly: scenarioP2NetMonthly,
      savingsTargetMonthly: scenarioSavingsTargetMonthly
    };

    const deltas: ScenarioDeltas = {
      combinedUsableMonthly: scenarioCombinedUsableMonthly - baselineCombinedUsableMonthly,
      totalExpensesMonthly: scenarioExp.totalMonthly - baselineExp.totalMonthly,
      netCashflowMonthly: scenarioNetCashflowMonthly - baselineNetCashflowMonthly,
      netAfterSavingsMonthly: scenarioNetAfterSavingsMonthly - baselineNetAfterSavingsMonthly,
      p1NetMonthly: scenarioP1NetMonthly - baselineP1NetMonthly,
      p2NetMonthly: scenarioP2NetMonthly - baselineP2NetMonthly,
      totalSuperMonthly: scenarioTotalSuperMonthly - baselineTotalSuperMonthly
    };

    return { result, deltas };
  };

  const calculatedScenarios: CalculatedScenarioEntry[] = scenariosList.map((scen) => {
    const { result, deltas } = computeScenarioData(scen);
    return {
      id: scen.id,
      name: scen.name,
      presetKey: scen.presetKey,
      rawConfig: scen,
      result,
      deltas
    };
  });

  const activeScenarioCalc =
    calculatedScenarios.find((s) => s.id === activeScenarioId) || calculatedScenarios[0] || null;

  return {
    baseline: baselineResult,
    scenario: activeScenarioCalc?.result || null,
    deltas: activeScenarioCalc?.deltas || null,
    multiScenarios: calculatedScenarios,
    activeScenarioId
  };
}
