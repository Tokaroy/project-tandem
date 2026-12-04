import { formatMoney } from '../utils/formatters.ts';
import { APP_VERSION, APP_NAME } from '../config/version.ts';
import { annualiseAmount, deannualiseToMonthly } from '../domain/calculator.ts';
import { resolveActiveScenario } from '../domain/scenarios.ts';
import { validateBackupPayload } from '../state/schema.ts';
import type {
  BackupParseResult,
  HouseholdSnapshot,
  LegacyAppStateInput,
  PartnerPosition
} from '../domain/types.ts';

export type ExportSnapshotInput = Omit<Partial<HouseholdSnapshot>, 'p1' | 'p2'> & {
  p1?: Partial<PartnerPosition> | null;
  p2?: Partial<PartnerPosition> | null;
};

export interface ExportCalculationInput {
  scenarioMode?: boolean;
  baseline?: ExportSnapshotInput | null;
  scenario?: ExportSnapshotInput | null;
}

function escapeCsvCell(value: unknown): string {
  const str = String(value ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Downloads a string content as a client-side file.
 */
function downloadFile(content: string, fileName: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Exports complete Project Tandem application state to a timestamped JSON backup file.
 */
export function exportStateToJson(state: LegacyAppStateInput): void {
  const dateStr = new Date().toISOString().split('T')[0];
  const fileName = `project-tandem-backup-${dateStr}.json`;
  const exportPayload = {
    version: APP_VERSION,
    exportedAt: new Date().toISOString(),
    appName: APP_NAME,
    state
  };
  const jsonContent = JSON.stringify(exportPayload, null, 2);
  downloadFile(jsonContent, fileName, 'application/json');
}

/**
 * Exports financial breakdown and expenses to a spreadsheet-compatible CSV file.
 */
export function exportStateToCsv(
  state: LegacyAppStateInput | null | undefined,
  calculatedData: ExportCalculationInput | null | undefined
): void {
  const safeState: LegacyAppStateInput = state && typeof state === 'object' ? state : {};
  const dateStr = new Date().toISOString().split('T')[0];
  const fileName = `project-tandem-summary-${dateStr}.csv`;
  const { partners = [], expenses = [] } = safeState;
  const isScenarioMode = Boolean(safeState.scenarioMode ?? calculatedData?.scenarioMode);
  const activeScenario = resolveActiveScenario(safeState);
  const current =
    isScenarioMode && calculatedData?.scenario
      ? calculatedData.scenario
      : calculatedData?.baseline;
  const exportedExpenses =
    isScenarioMode && Array.isArray(activeScenario?.expensesOverride)
      ? activeScenario.expensesOverride
      : expenses;
  const activeSavingsTarget =
    isScenarioMode &&
    activeScenario?.savingsTargetMonthly !== undefined &&
    activeScenario?.savingsTargetMonthly !== null
      ? Number(activeScenario.savingsTargetMonthly) || 0
      : Number(safeState.savingsTargetMonthly) || 0;

  const csvRows: Array<Array<string | number>> = [];

  csvRows.push(['PROJECT TANDEM - HOUSEHOLD FINANCIAL CLARITY REPORT']);
  csvRows.push(['Export Date', new Date().toLocaleDateString('en-AU')]);
  csvRows.push(['Mode', isScenarioMode ? 'What-If Scenario' : 'Baseline']);
  csvRows.push([]);

  csvRows.push(['--- EXECUTIVE CASHFLOW SUMMARY ---']);
  csvRows.push(['Metric', 'Monthly Amount', 'Annual Amount']);
  csvRows.push([
    'Net Monthly Cashflow (Surplus/Deficit)',
    formatMoney(current?.netCashflowMonthly || 0),
    formatMoney((current?.netCashflowMonthly || 0) * 12)
  ]);
  csvRows.push([
    'Savings Target Allocation',
    formatMoney(activeSavingsTarget),
    formatMoney(activeSavingsTarget * 12)
  ]);
  csvRows.push([
    'Net Cashflow After Savings',
    formatMoney(current?.netAfterSavingsMonthly || 0),
    formatMoney((current?.netAfterSavingsMonthly || 0) * 12)
  ]);
  csvRows.push([
    'Combined Spendable Income (Post-Tax)',
    formatMoney(current?.combinedUsableMonthly || 0),
    formatMoney(current?.combinedUsableAnnual || 0)
  ]);
  csvRows.push([
    'Total Expenses / Outgoings',
    formatMoney(current?.totalExpensesMonthly || 0),
    formatMoney((current?.totalExpensesMonthly || 0) * 12)
  ]);
  csvRows.push([
    'Total Employer Superannuation (Wealth Fund)',
    formatMoney(current?.totalSuperMonthly || 0),
    formatMoney((current?.totalSuperMonthly || 0) * 12)
  ]);
  csvRows.push([]);

  csvRows.push(['--- PARTNER INCOME & ATO TAX BREAKDOWN ---']);
  csvRows.push([
    'Partner Name',
    'Salary (Base)',
    'Frequency',
    'Extra Incomes (Annual)',
    'Gross Taxable (Annual)',
    'ATO Tax & Levy (Annual)',
    'Net Spendable (Monthly)'
  ]);

  partners.forEach((p, idx) => {
    const calc = idx === 0 ? current?.p1 : current?.p2;
    const baseSalary =
      isScenarioMode && calc?.primarySalaryAnnual !== undefined
        ? Math.round(calc.primarySalaryAnnual)
        : p.salary || 0;
    const salaryFrequency = isScenarioMode && calc ? 'annual' : p.salaryFrequency || 'annual';
    csvRows.push([
      p.name || `Partner ${idx + 1}`,
      baseSalary,
      salaryFrequency,
      formatMoney(calc?.extraIncomesAnnual || 0),
      formatMoney(calc?.taxableIncomeAnnual || 0),
      formatMoney(calc?.totalTaxAnnual || 0),
      formatMoney(calc?.spendableIncomeMonthly || 0)
    ]);
  });
  csvRows.push([]);

  csvRows.push(['--- HOUSEHOLD EXPENSE LINE ITEMS ---']);
  csvRows.push([
    'Expense Description',
    'Amount',
    'Frequency',
    'Assigned To',
    'Monthly Normalised Amount'
  ]);

  exportedExpenses.forEach((exp) => {
    const monthlyAmt = deannualiseToMonthly(annualiseAmount(exp.amount, exp.frequency));
    let assignedLabel = 'Shared (50/50)';
    if (exp.assignedTo === 'p1') assignedLabel = partners[0]?.name || 'Partner 1';
    if (exp.assignedTo === 'p2') assignedLabel = partners[1]?.name || 'Partner 2';

    csvRows.push([
      exp.label || 'Expense',
      exp.amount || 0,
      exp.frequency || 'monthly',
      assignedLabel,
      formatMoney(monthlyAmt)
    ]);
  });

  const csvString = csvRows.map((row) => row.map(escapeCsvCell).join(',')).join('\n');
  downloadFile(csvString, fileName, 'text/csv;charset=utf-8;');
}

/**
 * Validates and parses uploaded JSON string content for Tandem state import.
 */
export function parseStateFromJson(jsonContent: string): BackupParseResult {
  try {
    const parsed: unknown = JSON.parse(jsonContent);
    const validation = validateBackupPayload(parsed);

    if (!validation.valid) {
      return { success: false, error: validation.error };
    }

    return { success: true, state: validation.state };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    return { success: false, error: `JSON Parse Error: ${message}` };
  }
}
