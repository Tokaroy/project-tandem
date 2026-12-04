import { describe, it, expect, vi, afterEach } from 'vitest';
import { exportStateToJson, exportStateToCsv, parseStateFromJson } from './exporter.ts';
import { calculateHousehold } from '../domain/calculator.ts';
import { migrateAndNormalizeAppState } from '../state/schema.ts';

function parseCsvRow(line: string): string[] {
  const cells = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    if (inQuotes) {
      if (char === '"' && line[i + 1] === '"') {
        current += '"';
        i++;
      } else if (char === '"') {
        inQuotes = false;
      } else {
        current += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      cells.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  cells.push(current);
  return cells;
}

function setupDownloadMocks() {
  const capturedDownloads: Array<{ fileName: string; blob: Blob }> = [];
  const clickSpy = vi.fn();
  const appendChildSpy = vi.fn();
  const removeChildSpy = vi.fn();
  const createdAnchor = { href: '', download: '', click: clickSpy };

  vi.stubGlobal('document', {
    createElement: vi.fn(() => createdAnchor),
    body: {
      appendChild: appendChildSpy,
      removeChild: removeChildSpy
    }
  });

  const createObjectURLSpy = vi.fn((blob) => {
    capturedDownloads.push({ blob, fileName: createdAnchor.download });
    return 'blob:mock-tandem-url';
  });
  const revokeObjectURLSpy = vi.fn();

  vi.stubGlobal('URL', {
    createObjectURL: createObjectURLSpy,
    revokeObjectURL: revokeObjectURLSpy
  });

  return {
    capturedDownloads,
    createdAnchor,
    clickSpy,
    appendChildSpy,
    removeChildSpy,
    createObjectURLSpy,
    revokeObjectURLSpy
  };
}

describe('exporter utility unit tests', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe('parseStateFromJson', () => {
    it('successfully parses a valid backup JSON structure wrapped in state object', () => {
      const validBackup = JSON.stringify({
        version: '1.2.0',
        appName: 'Project Tandem',
        state: {
          partners: [{ id: 'p1', name: 'Alex' }, { id: 'p2', name: 'Sam' }],
          expenses: [{ id: 'x1', label: 'Rent', amount: 3000 }]
        }
      });

      const res = parseStateFromJson(validBackup);
      expect(res.success).toBe(true);
      expect(res.state!.partners).toHaveLength(2);
      expect(res.state!.expenses).toHaveLength(1);
    });

    it('successfully parses a raw state JSON object directly', () => {
      const rawState = JSON.stringify({
        partners: [{ id: 'p1' }],
        expenses: []
      });

      const res = parseStateFromJson(rawState);
      expect(res.success).toBe(true);
      expect(res.state!.schemaVersion).toBe(2);
      expect(res.state!.partners).toHaveLength(1);
    });

    it('migrates a legacy v1 backup with top-level scenario to schemaVersion 2', () => {
      const legacyV1Backup = JSON.stringify({
        version: '1.3.0',
        state: {
          partners: [
            { id: 'p1', name: 'Jordan', salary: 135000, salaryFrequency: 'annual', extraIncomes: [] },
            { id: 'p2', name: 'Taylor', salary: 92000, salaryFrequency: 'annual', extraIncomes: [] }
          ],
          expenses: [
            { id: 'x1', label: 'Mortgage', amount: 3600, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
          ],
          savingsTargetMonthly: 1800,
          scenarioMode: true,
          scenario: {
            name: 'Legacy Leave Plan',
            incomeOverrides: {
              p1: { salary: null, salaryPercent: 100 },
              p2: { salary: null, salaryPercent: 40 }
            },
            expensesOverride: null,
            savingsTargetMonthly: 1200
          }
        }
      });

      const res = parseStateFromJson(legacyV1Backup);
      expect(res.success).toBe(true);
      expect(res.state!.schemaVersion).toBe(2);
      expect('scenario' in res.state!).toBe(false);
      expect(res.state!.scenarios).toHaveLength(1);
      expect(res.state!.activeScenarioId).toBe(res.state!.scenarios[0].id);
      expect(res.state!.scenarios[0].name).toBe('Legacy Leave Plan');
      expect(res.state!.scenarios[0].incomeOverrides.p2.salaryPercent).toBe(40);
      expect(res.state!.scenarios[0].savingsTargetMonthly).toBe(1200);
      expect(res.state!.partners[0].name).toBe('Jordan');
      expect(res.state!.partners[1].salary).toBe(92000);
    });

    it('rejects invalid state missing partners or expenses arrays', () => {
      const missingExpenses = JSON.stringify({
        partners: [{ id: 'p1' }]
      });

      const res = parseStateFromJson(missingExpenses);
      expect(res.success).toBe(false);
      expect(res.error).toMatch(/Invalid backup file structure/i);
    });

    it('rejects non-array partners/expenses, primitive JSON, and null wrapped state', () => {
      for (const payload of [
        JSON.stringify({ partners: {}, expenses: [] }),
        JSON.stringify({ partners: [], expenses: null }),
        JSON.stringify({ state: null }),
        JSON.stringify('just-a-string'),
        JSON.stringify(12345)
      ]) {
        const res = parseStateFromJson(payload);
        expect(res.success).toBe(false);
        expect(res.error).toMatch(/Invalid backup file structure/i);
      }

      // Valid JSON literal `null` must also be safely rejected without throwing
      const nullJsonRes = parseStateFromJson(JSON.stringify(null));
      expect(nullJsonRes.success).toBe(false);
      expect(nullJsonRes.error).toBeTruthy();
    });

    it('returns error result for corrupted, empty, or undefined JSON text', () => {
      for (const badInput of ['{ invalid json content...', '', undefined]) {
        const res = parseStateFromJson(badInput as never);
        expect(res.success).toBe(false);
        expect(res.error).toMatch(/JSON Parse Error/i);
      }
    });
  });

  describe('exportStateToJson round-trip', () => {
    it('exports a wrapped JSON backup that round-trips cleanly through parseStateFromJson', async () => {
      const { capturedDownloads, createdAnchor, clickSpy, revokeObjectURLSpy } = setupDownloadMocks();

      const state = {
        partners: [
          { id: 'p1', name: 'Alex', salary: 120000, salaryFrequency: 'annual', extraIncomes: [] },
          { id: 'p2', name: 'Sam', salary: 85000, salaryFrequency: 'annual', extraIncomes: [] }
        ],
        expenses: [
          { id: 'x1', label: 'Rent / Mortgage', amount: 3800, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
        ],
        savingsTargetMonthly: 1500,
        scenarioMode: false,
        activeScenarioId: 'scen-1',
        scenarios: [
          {
            id: 'scen-1',
            name: 'Parental Leave',
            incomeOverrides: { p1: { salary: null, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 50 } },
            expensesOverride: null
          }
        ]
      };

      exportStateToJson(state);

      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(revokeObjectURLSpy).toHaveBeenCalledWith('blob:mock-tandem-url');
      expect(createdAnchor.download).toMatch(/^project-tandem-backup-\d{4}-\d{2}-\d{2}\.json$/);
      expect(capturedDownloads).toHaveLength(1);

      const jsonText = await capturedDownloads[0].blob.text();
      const parsedWrapper = JSON.parse(jsonText);
      expect(parsedWrapper.appName).toBe('Project Tandem');
      expect(parsedWrapper.version).toBeTruthy();

      const roundTrip = parseStateFromJson(jsonText);
      expect(roundTrip.success).toBe(true);
      expect(roundTrip.state!.schemaVersion).toBe(2);
      expect('scenario' in roundTrip.state!).toBe(false);
      expect(roundTrip.state).toEqual(migrateAndNormalizeAppState(state));
      expect(roundTrip.state!.partners[0]).toMatchObject({
        id: 'p1',
        name: 'Alex',
        initials: 'P1',
        salary: 120000,
        superMode: 'rate',
        superRate: 12,
        hasHecsHelpDebt: false
      });
      expect(roundTrip.state!.partners[1]).toMatchObject({
        id: 'p2',
        name: 'Sam',
        initials: 'P2',
        salary: 85000,
        superMode: 'rate',
        superRate: 12
      });
      expect(roundTrip.state!.scenarios[0]).toMatchObject({
        id: 'scen-1',
        name: 'Parental Leave',
        presetKey: 'custom',
        savingsTargetMonthly: 1500,
        incomeOverrides: {
          p1: { salary: null, salaryPercent: 100 },
          p2: { salary: null, salaryPercent: 50 }
        },
        expensesOverride: null
      });
    });
  });

  describe('exportStateToCsv', () => {
    it('applies RFC-4180 CSV quoting to comma-formatted currency values, quotes, and special characters', async () => {
      const { capturedDownloads, createdAnchor, clickSpy } = setupDownloadMocks();

      const state = {
        partners: [
          { id: 'p1', name: 'Alex, Jr.', salary: 120000, salaryFrequency: 'annual', extraIncomes: [] },
          { id: 'p2', name: 'Sam "Dev"', salary: 85000, salaryFrequency: 'annual', extraIncomes: [] }
        ],
        expenses: [
          { id: 'x1', label: 'Rent, Strata "East"\nUnit 4', amount: 3800, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' },
          { id: 'x2', label: 'Zero Expense', amount: 0, frequency: 'monthly', assignedTo: 'p1', category: 'General' }
        ],
        savingsTargetMonthly: 1500,
        scenarioMode: false
      };

      const calculatedData = {
        scenarioMode: false,
        baseline: {
          netCashflowMonthly: 6216,
          netAfterSavingsMonthly: 4716,
          combinedUsableMonthly: 13083,
          combinedUsableAnnual: 156996,
          totalExpensesMonthly: 6867,
          totalSuperMonthly: 2050,
          p1: { extraIncomesAnnual: 0, taxableIncomeAnnual: 120000, totalTaxAnnual: 31188, spendableIncomeMonthly: 7401 },
          p2: { extraIncomesAnnual: 0, taxableIncomeAnnual: 85000, totalTaxAnnual: 18988, spendableIncomeMonthly: 5682 }
        }
      };

      exportStateToCsv(state, calculatedData);

      expect(clickSpy).toHaveBeenCalledTimes(1);
      expect(createdAnchor.download).toMatch(/^project-tandem-summary-\d{4}-\d{2}-\d{2}\.csv$/);

      const csvText = await capturedDownloads[0].blob.text();
      const lines = csvText.split('\n');

      // Raw CSV must quote comma-formatted currency like "$6,216" so columns stay aligned
      expect(csvText).toContain('Net Monthly Cashflow (Surplus/Deficit),"$6,216","$74,592"');
      expect(csvText).toContain('Combined Spendable Income (Post-Tax),"$13,083","$156,996"');
      // Quotes inside text cells must be doubled and embedded newlines quoted per RFC-4180
      expect(csvText).toContain('"Sam ""Dev"""');
      expect(csvText).toContain('"Rent, Strata ""East""\nUnit 4"');
      // Unquoted $0 remains $0
      expect(csvText).toContain('Zero Expense,0,monthly,"Alex, Jr.",$0');

      const summaryRow = lines.find((l: string) => l.startsWith('Net Monthly Cashflow')) || '';
      expect(parseCsvRow(summaryRow)).toEqual([
        'Net Monthly Cashflow (Surplus/Deficit)',
        '$6,216',
        '$74,592'
      ]);

      // Parse full CSV rows preserving multiline quoted cells
      const startOfExpense = csvText.indexOf('"Rent, Strata');
      const endOfExpense = csvText.indexOf('\nZero Expense');
      const multilineExpenseRaw = csvText.slice(startOfExpense, endOfExpense);
      expect(parseCsvRow(multilineExpenseRaw)).toEqual([
        'Rent, Strata "East"\nUnit 4',
        '3800',
        'monthly',
        'Shared (50/50)',
        '$3,800'
      ]);
    });

    it('exports What-If scenario figures and expensesOverride when state.scenarioMode is true', async () => {
      const { capturedDownloads } = setupDownloadMocks();

      const state = {
        partners: [
          { id: 'p1', name: 'Alex', salary: 120000, salaryFrequency: 'annual', extraIncomes: [] },
          { id: 'p2', name: 'Sam', salary: 85000, salaryFrequency: 'annual', extraIncomes: [] }
        ],
        expenses: [
          { id: 'x1', label: 'Baseline Rent', amount: 3000, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
        ],
        savingsTargetMonthly: 1500,
        scenarioMode: true,
        activeScenarioId: 'scen-override',
        scenarios: [
          {
            id: 'scen-override',
            name: 'Mortgage Surge',
            incomeOverrides: { p1: { salary: null, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 50 } },
            expensesOverride: [
              { id: 'sx1', label: 'Scenario Mortgage', amount: 4200, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' },
              { id: 'sx2', label: 'Weekly Childcare', amount: 300, frequency: 'weekly', assignedTo: 'p2', category: 'Childcare' }
            ],
            savingsTargetMonthly: 1500
          }
        ],
        scenario: {
          id: 'scen-override',
          name: 'Mortgage Surge',
          incomeOverrides: { p1: { salary: null, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 50 } },
          expensesOverride: [
            { id: 'sx1', label: 'Scenario Mortgage', amount: 4200, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' },
            { id: 'sx2', label: 'Weekly Childcare', amount: 300, frequency: 'weekly', assignedTo: 'p2', category: 'Childcare' }
          ],
          savingsTargetMonthly: 1500
        }
      };

      const calculatedData = calculateHousehold(state);
      exportStateToCsv(state, calculatedData);

      const csvText = await capturedDownloads[0].blob.text();
      expect(csvText).toContain('Mode,What-If Scenario');
      expect(csvText).toContain('Scenario Mortgage,4200,monthly,Shared (50/50),"$4,200"');
      expect(csvText).toContain('Weekly Childcare,300,weekly,Sam,"$1,300"');
      expect(csvText).not.toContain('Baseline Rent');
    });

    it('exports zero expense rows when scenario.expensesOverride is an empty array', async () => {
      const { capturedDownloads } = setupDownloadMocks();

      const state = {
        partners: [
          { id: 'p1', name: 'Alex', salary: 0, salaryFrequency: 'annual', extraIncomes: [] },
          { id: 'p2', name: 'Sam', salary: 0, salaryFrequency: 'annual', extraIncomes: [] }
        ],
        expenses: [
          { id: 'x1', label: 'Baseline Rent', amount: 3000, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
        ],
        savingsTargetMonthly: 0,
        scenarioMode: true,
        activeScenarioId: 'scen-zero',
        scenarios: [
          {
            id: 'scen-zero',
            name: 'Zero Baseline',
            incomeOverrides: { p1: { salary: 0, salaryPercent: 100 }, p2: { salary: 0, salaryPercent: 100 } },
            expensesOverride: [],
            savingsTargetMonthly: 0
          }
        ],
        scenario: {
          id: 'scen-zero',
          name: 'Zero Baseline',
          incomeOverrides: { p1: { salary: 0, salaryPercent: 100 }, p2: { salary: 0, salaryPercent: 100 } },
          expensesOverride: [],
          savingsTargetMonthly: 0
        }
      };

      const calculatedData = calculateHousehold(state);
      exportStateToCsv(state, calculatedData);

      const csvText = await capturedDownloads[0].blob.text();
      expect(csvText).toContain('Mode,What-If Scenario');
      expect(csvText).toContain('Net Monthly Cashflow (Surplus/Deficit),$0,$0');
      expect(csvText).toContain('Total Expenses / Outgoings,$0,$0');
      expect(csvText).not.toContain('Baseline Rent');
    });

    it('falls back to baseline expenses in scenarioMode when expensesOverride is null', async () => {
      const { capturedDownloads } = setupDownloadMocks();

      const state = {
        partners: [
          { id: 'p1', name: 'Alex', salary: 120000, salaryFrequency: 'annual', extraIncomes: [] },
          { id: 'p2', name: 'Sam', salary: 85000, salaryFrequency: 'annual', extraIncomes: [] }
        ],
        expenses: [
          { id: 'x1', label: 'Baseline Rent', amount: 3000, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
        ],
        savingsTargetMonthly: 1500,
        scenarioMode: true,
        activeScenarioId: 'scen-income-only',
        scenarios: [
          {
            id: 'scen-income-only',
            name: 'Income Cut Only',
            incomeOverrides: { p1: { salary: null, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 50 } },
            expensesOverride: null,
            savingsTargetMonthly: 1500
          }
        ],
        scenario: {
          id: 'scen-income-only',
          name: 'Income Cut Only',
          incomeOverrides: { p1: { salary: null, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 50 } },
          expensesOverride: null,
          savingsTargetMonthly: 1500
        }
      };

      const calculatedData = calculateHousehold(state);
      exportStateToCsv(state, calculatedData);

      const csvText = await capturedDownloads[0].blob.text();
      expect(csvText).toContain('Mode,What-If Scenario');
      expect(csvText).toContain('Baseline Rent,3000,monthly,Shared (50/50),"$3,000"');
    });

    it('resolves activeScenarioId cleanly from multi-scenario v2 state when state.scenario is absent', async () => {
      const { capturedDownloads } = setupDownloadMocks();

      const state = {
        schemaVersion: 2,
        partners: [
          { id: 'p1', name: 'Alex', salary: 120000, salaryFrequency: 'annual', extraIncomes: [] },
          { id: 'p2', name: 'Sam', salary: 85000, salaryFrequency: 'annual', extraIncomes: [] }
        ],
        expenses: [
          { id: 'x1', label: 'Baseline Rent', amount: 3000, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
        ],
        savingsTargetMonthly: 1500,
        scenarioMode: true,
        activeScenarioId: 'scen-2',
        scenarios: [
          {
            id: 'scen-1',
            name: 'Scenario One',
            presetKey: 'custom',
            incomeOverrides: { p1: { salary: null, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 100 } },
            expensesOverride: [
              { id: 's1x', label: 'Scenario One Expense', amount: 1111, frequency: 'monthly', assignedTo: 'shared', category: 'General' }
            ],
            savingsTargetMonthly: 1000
          },
          {
            id: 'scen-2',
            name: 'Promotion + Rate Rise',
            presetKey: 'custom',
            incomeOverrides: { p1: { salary: 145000, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 50 } },
            expensesOverride: [
              { id: 's2x', label: 'Scenario Two Mortgage', amount: 4600, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
            ],
            savingsTargetMonthly: 2400
          }
        ]
      };

      const calculatedData = calculateHousehold(state);
      exportStateToCsv(state, calculatedData);

      const csvText = await capturedDownloads[0].blob.text();
      const lines = csvText.split('\n');

      expect(csvText).toContain('Mode,What-If Scenario');
      expect(csvText).toContain('Savings Target Allocation,"$2,400","$28,800"');

      const p1Row = parseCsvRow(lines.find((l: string) => l.startsWith('Alex,')) || '');
      const p2Row = parseCsvRow(lines.find((l: string) => l.startsWith('Sam,')) || '');
      expect(p1Row[1]).toBe('145000');
      expect(p1Row[2]).toBe('annual');
      expect(p2Row[1]).toBe('42500');
      expect(p2Row[2]).toBe('annual');

      expect(csvText).toContain('Scenario Two Mortgage,4600,monthly,Shared (50/50),"$4,600"');
      expect(csvText).not.toContain('Scenario One Expense');
      expect(csvText).not.toContain('Baseline Rent');
    });
  });
});
