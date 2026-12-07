import { test, expect } from '@playwright/test';

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December'
];

async function getBrowserMonthContext(page) {
  return page.evaluate((months) => {
    const now = new Date();
    const currentYear = now.getFullYear();
    const monthIdx = now.getMonth();
    const nextMonthIdx = (monthIdx + 1) % 12;
    const monthKey = `${currentYear}-${String(monthIdx + 1).padStart(2, '0')}`;
    return {
      monthKey,
      currentMonthName: months[monthIdx],
      nextMonthName: months[nextMonthIdx],
      currentYear
    };
  }, MONTH_NAMES);
}

test.describe('Project Tandem v1.3.2 Live Overview Intelligence & Closeout Suite', () => {
  test('V132-01: Dynamic calendar month pill renders current browser month without prototype placeholders', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const monthCtx = await getBrowserMonthContext(page);

    await expect(page.locator('.month-pill-label')).toHaveText(monthCtx.currentMonthName);
    await expect(page.locator('button.btn-close-month')).toHaveText(
      `Close out ${monthCtx.currentMonthName}`
    );

    const bodyText = await page.innerText('body');
    expect(bodyText).not.toContain('Rent is 55%');
    expect(bodyText).not.toContain('$10,500');
  });

  test('V132-02: Inline Monthly savings target updates progress ring & free cashflow live and persists across reload', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const targetInput = page.locator('input[aria-label="Monthly savings target"]');
    const ringPct = page.locator('.ring-pct-number');
    const ringBar = page.locator('.progress-ring-svg .ring-bar');
    const freeSubtext = page.locator('.hero-free-subtext');
    const targetSubtext = page.locator('.savings-target-row .flow-row-sub');

    await expect(targetInput).toHaveValue('1500');
    await expect(ringPct).toHaveText('100%');
    const initialFreeText = await freeSubtext.innerText();
    const initialOffset = await ringBar.getAttribute('stroke-dashoffset');

    // Raise target above monthly net buffer so progress ring drops below 100% and free cashflow becomes $0
    await targetInput.fill('8000');

    await expect(ringPct).not.toHaveText('100%');
    const updatedPctText = await ringPct.innerText();
    const updatedPctNum = Number.parseInt(updatedPctText, 10);
    expect(updatedPctNum).toBeGreaterThan(0);
    expect(updatedPctNum).toBeLessThan(100);

    const updatedOffset = await ringBar.getAttribute('stroke-dashoffset');
    expect(Number(updatedOffset)).toBeGreaterThan(Number(initialOffset));

    await expect(freeSubtext).toContainText('$0 free after savings');
    expect(await freeSubtext.innerText()).not.toBe(initialFreeText);
    await expect(targetSubtext).toContainText(`Baseline goal · ${updatedPctText} funded`);

    // Reload and verify persisted target, ring, and free cashflow
    await page.reload();

    await expect(targetInput).toHaveValue('8000');
    await expect(ringPct).toHaveText(updatedPctText);
    await expect(freeSubtext).toContainText('$0 free after savings');
    await expect(targetSubtext).toContainText(`Baseline goal · ${updatedPctText} funded`);
  });

  test('V132-03: Clicking "Model it →" creates and activates +$500/mo stress-test scenario with -$500 cashflow delta', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const baselineBufferText = await page.locator('.hero-hero-number').innerText();
    const baselineBuffer = Number(baselineBufferText.replace(/[^0-9.-]/g, ''));

    // Expand Calm Home progressive-disclosure drawer to inspect contextual insight
    const disclosureToggle = page.locator('button.calm-disclosure-toggle');
    await expect(disclosureToggle).toBeVisible();
    await disclosureToggle.click();

    const modelBtn = page.locator('button.intel-link:has-text("Model it →")');
    await expect(modelBtn).toBeVisible();
    await modelBtn.click();

    const whatIfSection = page.locator('section[aria-label="What-If Scenario Stress Test"]');
    await expect(whatIfSection).toBeVisible();

    const activePill = page.locator('.saved-scenario-pill.active');
    await expect(activePill).toContainText('+$500/mo');
    await expect(activePill.locator('.saved-scenario-select')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // ScenarioEngine renders Unicode minus U+2212 ("−$500 vs your normal month")
    await expect(whatIfSection).toContainText(/[−-]\$500 vs your normal month/);

    const scenBufferText = await whatIfSection
      .locator('div:text-is("Left over each month") + div')
      .innerText();
    const scenBuffer = Number(scenBufferText.replace(/[^0-9.-]/g, ''));
    expect(baselineBuffer - scenBuffer).toBe(500);
  });

  test('V132-04: Closing month persists closedMonths, avoids duplicate counting on re-close, and retains closed state across reload', async ({
    page
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const monthCtx = await getBrowserMonthContext(page);
    const closeBtn = page.locator('button.btn-close-month');
    const dialog = page.locator('[role="dialog"][aria-labelledby="month-closed-title"]');

    // First close-out
    await closeBtn.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('#month-closed-title')).toHaveText(
      `${monthCtx.currentMonthName} closed out`
    );
    await expect(dialog.locator('.celebrate-stats-row')).toContainText('1');
    await expect(dialog.locator('.celebrate-stats-row')).toContainText('month on target');
    await expect(dialog.locator('.celebrate-stats-row')).toContainText('$1,500');
    await expect(dialog.locator('.celebrate-stats-row')).toContainText(
      `saved in ${monthCtx.currentYear}`
    );

    // Dismiss modal via Start Next Month button
    await dialog.locator('.btn-start-next').click();
    await expect(dialog).toHaveCount(0);
    await expect(closeBtn).toHaveClass(/btn-close-month-closed/);
    await expect(closeBtn).toHaveText(`${monthCtx.currentMonthName} closed out ✓`);

    // Verify localStorage has exactly 1 closedMonths entry for monthKey
    const storedAfterFirst = await page.evaluate(() => {
      const raw = localStorage.getItem('project_tandem_app_v1');
      return raw ? JSON.parse(raw) : null;
    });
    expect(storedAfterFirst.closedMonths).toHaveLength(1);
    expect(storedAfterFirst.closedMonths[0].monthKey).toBe(monthCtx.monthKey);
    expect(storedAfterFirst.closedMonths[0].savedAmount).toBe(1500);
    expect(storedAfterFirst.closedMonths[0].hitTarget).toBe(true);

    // Re-close in the same month -> must NOT double-count
    await closeBtn.click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('.celebrate-stats-row')).toContainText('1');
    await expect(dialog.locator('.celebrate-stats-row')).toContainText('month on target');
    await expect(dialog.locator('.celebrate-stats-row')).toContainText('$1,500');

    const storedAfterSecond = await page.evaluate(() => {
      const raw = localStorage.getItem('project_tandem_app_v1');
      return raw ? JSON.parse(raw) : null;
    });
    expect(storedAfterSecond.closedMonths).toHaveLength(1);

    // Reload and verify closed state persists
    await page.reload();
    await expect(closeBtn).toHaveClass(/btn-close-month-closed/);
    await expect(closeBtn).toHaveText(`${monthCtx.currentMonthName} closed out ✓`);
  });
});
