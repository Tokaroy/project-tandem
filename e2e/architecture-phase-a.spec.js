import fs from 'node:fs';
import path from 'node:path';
import { test, expect } from '@playwright/test';

async function readDownloadText(download) {
  const stream = await download.createReadStream();
  const chunks = [];
  for await (const chunk of stream) {
    chunks.push(chunk);
  }
  return Buffer.concat(chunks).toString('utf8');
}

test.describe('Project Tandem — Phase A Architecture & Resilience E2E Suite', () => {
  test('ARCH-01a: Migrates legacy household_clarity_app_v1 state cleanly to schemaVersion 2 on cold load', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.addInitScript(() => {
      if (!sessionStorage.getItem('arch01a_seeded')) {
        sessionStorage.setItem('arch01a_seeded', '1');
        localStorage.clear();
        localStorage.setItem(
          'household_clarity_app_v1',
          JSON.stringify({
            partners: [
              { id: 'p1', name: 'Jordan', salary: 140000, salaryFrequency: 'annual', extraIncomes: [] },
              { id: 'p2', name: 'Taylor', salary: 95000, salaryFrequency: 'annual', extraIncomes: [] }
            ],
            expenses: [
              { id: 'x1', label: 'City Rent', amount: 3400, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
            ],
            savingsTargetMonthly: 1800,
            scenarioMode: false,
            scenario: {
              name: 'Legacy Leave',
              incomeOverrides: {
                p1: { salary: null, salaryPercent: 100 },
                p2: { salary: null, salaryPercent: 45 }
              },
              expensesOverride: null,
              savingsTargetMonthly: 1200
            }
          })
        );
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await expect(page.locator('.sidebar-brand-sub')).toHaveText('Jordan & Taylor');
    await expect(page.locator('.hero-hero-number')).toBeVisible();

    // Verify Income tab displays migrated salaries
    await page.locator('.sidebar-nav-item:has-text("Income")').click();
    const cards = page.locator('.partner-card');
    await expect(cards.nth(0).locator('input[type="number"]').first()).toHaveValue('140000');
    await expect(cards.nth(1).locator('input[type="number"]').first()).toHaveValue('95000');

    // Verify localStorage persisted schemaVersion 2 without top-level scenario
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('project_tandem_app_v1')));
    expect(stored.schemaVersion).toBe(2);
    expect('scenario' in stored).toBe(false);
    expect(stored.partners[0].name).toBe('Jordan');
    expect(stored.partners[0].salary).toBe(140000);
    expect(stored.partners[1].name).toBe('Taylor');
    expect(stored.partners[1].salary).toBe(95000);
    expect(stored.scenarios).toHaveLength(1);
    expect(stored.scenarios[0].name).toBe('Legacy Leave');
    expect(stored.scenarios[0].incomeOverrides.p2.salaryPercent).toBe(45);
    expect(stored.scenarios[0].savingsTargetMonthly).toBe(1200);
    expect(stored.activeScenarioId).toBe(stored.scenarios[0].id);

    // Reload and confirm migrated state persists cleanly
    await page.reload();
    await expect(page.locator('.sidebar-brand-sub')).toHaveText('Jordan & Taylor');

    const bodyText = await page.innerText('body');
    expect(bodyText).not.toContain('NaN');
    expect(bodyText).not.toContain('undefined');
    expect(errors).toEqual([]);
  });

  test('ARCH-01b: Migrates v1 project_tandem_app_v1 with top-level scenario to schemaVersion 2', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.addInitScript(() => {
      if (!sessionStorage.getItem('arch01b_seeded')) {
        sessionStorage.setItem('arch01b_seeded', '1');
        localStorage.clear();
        localStorage.setItem(
          'project_tandem_app_v1',
          JSON.stringify({
            partners: [
              { id: 'p1', name: 'Morgan', salary: 165000, salaryFrequency: 'annual', extraIncomes: [] },
              { id: 'p2', name: 'Casey', salary: 88000, salaryFrequency: 'annual', extraIncomes: [] }
            ],
            expenses: [
              { id: 'x1', label: 'Mortgage', amount: 3900, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
            ],
            savingsTargetMonthly: 2000,
            scenarioMode: true,
            scenario: {
              name: 'Rate Stress v1',
              incomeOverrides: {
                p1: { salary: 175000, salaryPercent: 100 },
                p2: { salary: null, salaryPercent: 50 }
              },
              expensesOverride: null,
              savingsTargetMonthly: 2100
            }
          })
        );
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await expect(page.locator('.sidebar-brand-sub')).toHaveText('Morgan & Casey');

    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('project_tandem_app_v1')));
    expect(stored.schemaVersion).toBe(2);
    expect('scenario' in stored).toBe(false);
    expect(stored.scenarioMode).toBe(true);
    expect(stored.partners[0].name).toBe('Morgan');
    expect(stored.partners[0].salary).toBe(165000);
    expect(stored.partners[1].name).toBe('Casey');
    expect(stored.partners[1].salary).toBe(88000);
    expect(stored.scenarios).toHaveLength(1);
    expect(stored.scenarios[0].name).toBe('Rate Stress v1');
    expect(stored.scenarios[0].incomeOverrides.p1.salary).toBe(175000);
    expect(stored.scenarios[0].incomeOverrides.p2.salaryPercent).toBe(50);
    expect(stored.scenarios[0].savingsTargetMonthly).toBe(2100);
    expect(stored.activeScenarioId).toBe(stored.scenarios[0].id);

    // Check What-if tab displays migrated scenario pill
    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    await expect(page.locator('.saved-scenario-pill.active')).toContainText('Rate Stress v1');

    expect(errors).toEqual([]);
  });

  test('ARCH-02: Corrupted legacy trial keys neither crash nor trigger a paywall/lockout modal', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    for (const badValue of ['not-a-number', '-500', 'Infinity']) {
      await page.evaluate((val) => {
        localStorage.setItem('tandem_trial_installed_at', val);
        localStorage.setItem('tandem_trial_simulated_expired', 'true');
      }, badValue);

      await page.reload();

      const statusLabel = page.locator('.sidebar-status-label');
      await expect(statusLabel).toBeVisible();
      await expect(statusLabel).toHaveText('Free · 100% Local-First');
      await expect(page.locator('.paywall-modal')).toHaveCount(0);
      await expect(page.locator('[role="dialog"]')).toHaveCount(0);
      await expect(page.locator('.hero-hero-number')).toBeVisible();

      const bodyText = await page.innerText('body');
      expect(bodyText).not.toContain('NaN');
      expect(bodyText).not.toContain('Infinity');
      expect(bodyText).not.toContain('undefined');
    }

    expect(errors).toEqual([]);
  });

  test('ARCH-03: ExpenseSection displays exact "$0 / mo" and "0 outgoings" when all expenses are deleted', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.locator('.sidebar-nav-item:has-text("Expenses")').click();
    await expect(page.locator('.expenses-total-amt')).toBeVisible();

    const deleteButtons = page.locator('.expense-card-item button[title="Delete item"]');
    while ((await deleteButtons.count()) > 0) {
      await deleteButtons.first().click();
    }

    await expect(page.locator('.expenses-total-amt')).toHaveText('$0 / mo');
    await expect(page.locator('.expenses-total-amt')).not.toHaveText('$1 / mo');
    await expect(page.locator('.expenses-count-tag')).toHaveText('· 0 outgoings');
    await expect(page.locator('.cat-filter-btn:has-text("All")')).toHaveText('All 0');
    await expect(page.locator('.donut-chart-placeholder')).toHaveText('No expense data to display chart.');

    const bodyText = await page.innerText('body');
    expect(bodyText).not.toContain('NaN');
    expect(bodyText).not.toContain('Infinity');
  });

  test('ARCH-04: Multi-scenario v2 CSV export resolves activeScenarioId set to scenario #2 without state.scenario', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.addInitScript(() => {
      if (!sessionStorage.getItem('arch04_seeded')) {
        sessionStorage.setItem('arch04_seeded', '1');
        localStorage.clear();
        localStorage.setItem(
          'project_tandem_app_v1',
          JSON.stringify({
            schemaVersion: 2,
            partners: [
              { id: 'p1', name: 'Alex', salary: 120000, salaryFrequency: 'annual', extraIncomes: [] },
              { id: 'p2', name: 'Sam', salary: 85000, salaryFrequency: 'annual', extraIncomes: [] }
            ],
            expenses: [
              { id: 'x1', label: 'Baseline Rent', amount: 3800, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
            ],
            savingsTargetMonthly: 1500,
            scenarioMode: false,
            activeScenarioId: 'scen-1',
            scenarios: [
              {
                id: 'scen-1',
                name: 'Scenario One',
                presetKey: 'custom',
                incomeOverrides: { p1: { salary: null, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 50 } },
                expensesOverride: null,
                savingsTargetMonthly: 1500
              },
              {
                id: 'scen-2',
                name: 'Promo + Hike #2',
                presetKey: 'custom',
                incomeOverrides: { p1: { salary: 145000, salaryPercent: 100 }, p2: { salary: null, salaryPercent: 50 } },
                expensesOverride: [
                  { id: 'sx2', label: 'Scenario Two Mortgage', amount: 4600, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' }
                ],
                savingsTargetMonthly: 2400
              }
            ]
          })
        );
      }
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Select scenario #2 via UI pill
    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    const scen2Pill = page.locator('.saved-scenario-pill:has-text("Promo + Hike #2")');
    await scen2Pill.locator('.saved-scenario-select').click();
    await expect(scen2Pill).toHaveClass(/active/);
    await expect(scen2Pill.locator('.saved-scenario-select')).toHaveAttribute('aria-pressed', 'true');

    // Verify stored v2 state updated activeScenarioId without adding top-level scenario
    const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('project_tandem_app_v1')));
    expect(stored.activeScenarioId).toBe('scen-2');
    expect(stored.scenarioMode).toBe(true);
    expect('scenario' in stored).toBe(false);

    // Export CSV and verify scenario #2 figures are resolved cleanly
    await page.locator('.sidebar-meta-btn:has-text("Export")').click();
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('button:has-text("Download CSV Report")').click()
    ]);
    const csvText = await readDownloadText(csvDownload);

    expect(csvText).toContain('Mode,What-If Scenario');
    expect(csvText).toContain('Savings Target Allocation,"$2,400","$28,800"');
    expect(csvText).toContain('Alex,145000,annual,');
    expect(csvText).toContain('Sam,42500,annual,');
    expect(csvText).toContain('Scenario Two Mortgage,4600,monthly,Shared (50/50),"$4,600"');
    expect(csvText).not.toContain('Baseline Rent');

    expect(errors).toEqual([]);
  });

  test('ARCH-05: Widget ErrorBoundary isolates chart chunk failure without crashing ExpenseSection', async ({ page }) => {
    await page.route(/CashflowDonutChart/i, (route) => route.abort('failed'));

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.locator('.sidebar-nav-item:has-text("Expenses")').click();

    const fallbackWidget = page.locator('.error-boundary-widget');
    await expect(fallbackWidget).toBeVisible();
    await expect(fallbackWidget.locator('.error-boundary-widget-title')).toHaveText('Chart unavailable');
    await expect(fallbackWidget.locator('button:has-text("Retry")')).toBeVisible();

    // Rest of ExpenseSection and app shell remain alive and interactive
    await expect(page.locator('.expenses-total-amt')).toBeVisible();
    const initialCount = await page.locator('.expense-card-item').count();
    expect(initialCount).toBeGreaterThan(0);

    await page.locator('input[placeholder*="Rent, Groceries"]').fill('Coffee Beans');
    await page.locator('form.add-expense-box input[type="number"]').fill('60');
    await page.locator('form.add-expense-box button[type="submit"]').click();
    await expect(page.locator('.expense-card-item')).toHaveCount(initialCount + 1);
  });

  test('ARCH-06: Service worker script is served and built dist/sw.js has stamped cache version', async ({ page }) => {
    const swResponse = await page.request.get('/sw.js');
    expect(swResponse.status()).toBe(200);
    const swBody = await swResponse.text();
    expect(swBody).toContain('tandem-cache-');
    expect(swBody).toContain('APP_SHELL_ASSETS');

    const distSwPath = path.resolve(process.cwd(), 'dist', 'sw.js');
    if (fs.existsSync(distSwPath)) {
      const distSw = fs.readFileSync(distSwPath, 'utf8');
      expect(distSw).toMatch(/const CACHE_NAME = 'tandem-cache-[^']+';/);
      expect(distSw).not.toContain('__BUILD_HASH__');
    }
  });
});
