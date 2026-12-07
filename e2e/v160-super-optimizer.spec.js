import { test, expect } from '@playwright/test';

function parseCurrency(text) {
  const cleaned = text.replace(/[^0-9-]/g, '');
  return Number(cleaned);
}

test.describe('Project Tandem v1.6.0 Super Optimizer & Dual-Partner Scenario Suite', () => {
  test('V160-01: SuperOptimizer models $32,500 cap, switches partners, flags Over Cap breach, applies sacrifice to Partner 1, and persists across reload', async ({
    page
  }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Record baseline Overview cashflow and monthly super before applying salary sacrifice
    const baselineCashflow = parseCurrency(await page.locator('.hero-hero-number').innerText());
    const superRow = page.locator('.flow-row', { hasText: 'Super building' });
    const baselineSuperMonthly = parseCurrency(
      await superRow.locator('.flow-row-amount').innerText()
    );
    expect(baselineSuperMonthly).toBe(2050);

    // Navigate to Income tab and switch to Super Estimator view
    await page.locator('.sidebar-nav-item:has-text("Income")').click();
    await page
      .locator('[role="tablist"][aria-label="Income views"] button[role="tab"]:has-text("Super Estimator")')
      .click();
    const optimizer = page.locator('section.super-optimizer-card');
    await expect(optimizer).toBeVisible();
    await expect(optimizer.locator('.super-optimizer-title')).toHaveText(
      'Super Salary Sacrifice Estimator'
    );
    await expect(optimizer).toContainText('$32,500/yr concessional cap (15% fund tax)');
    await expect(optimizer.locator('.compliance-estimate-note[role="note"]')).toBeVisible();

    // Alex is selected by default with $14,400 employer SG / $32,500 cap (44% used)
    const alexBtn = optimizer.locator('.super-partner-btn:has-text("Alex")');
    const samBtn = optimizer.locator('.super-partner-btn:has-text("Sam")');
    await expect(alexBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(samBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(optimizer.locator('.super-cap-label')).toContainText('$14,400 / $32,500 yr');
    await expect(optimizer.locator('.super-cap-badge')).toHaveText('44% used');
    await expect(optimizer.locator('.super-cap-sub')).toContainText('Remaining Headroom: $18,100/yr');

    // Switch to Sam ($10,200 SG / $32,500 cap, HECS reportable super note)
    await samBtn.click();
    await expect(samBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(alexBtn).toHaveAttribute('aria-pressed', 'false');
    await expect(optimizer.locator('.super-cap-label')).toContainText('$10,200 / $32,500 yr');
    await expect(optimizer.locator('.super-cap-badge')).toHaveText('31% used');
    await expect(optimizer.locator('.super-cap-sub')).toContainText('Remaining Headroom: $22,300/yr');
    await expect(optimizer.locator('.super-note-info')).toContainText(
      'HECS/HELP repayment stays unchanged at $187/mo (reportable super)'
    );

    // Switch back to Alex and select $1,000/mo preset
    await alexBtn.click();
    const preset1000 = optimizer.locator('.super-preset-chip:has-text("$1,000/mo")');
    await preset1000.click();
    await expect(preset1000).toHaveAttribute('aria-pressed', 'true');
    await expect(optimizer.locator('input[aria-label="Monthly salary sacrifice amount"]')).toHaveValue(
      '1000'
    );

    // Verify cap meter and 4 live impact metrics at $1,000/mo for Alex (30% marginal + 2% Medicare - 15% fund tax)
    await expect(optimizer.locator('.super-cap-label')).toContainText('$26,400 / $32,500 yr');
    await expect(optimizer.locator('.super-cap-badge')).toHaveText('81% used');
    await expect(optimizer.locator('.super-cap-sub')).toContainText('Remaining Headroom: $6,100/yr');

    const metricBoxes = optimizer.locator('.super-metric-box');
    await expect(metricBoxes.nth(0)).toContainText('Take-Home Cost');
    await expect(metricBoxes.nth(0)).toContainText('-$680/mo');
    await expect(metricBoxes.nth(1)).toContainText('Net Super Added');
    await expect(metricBoxes.nth(1)).toContainText('+$850/mo');
    await expect(metricBoxes.nth(2)).toContainText('Net Tax Saved');
    await expect(metricBoxes.nth(2)).toContainText('+$2,040/yr');
    await expect(metricBoxes.nth(3)).toContainText('5-Yr Illustrative Super');
    await expect(metricBoxes.nth(3)).toContainText('+$57,498');

    // Verify $1,500/mo and Cap Limit ($1,508) remain under $32,500 cap, while $2,000/mo triggers Over Cap breach
    await optimizer.locator('.super-preset-chip:has-text("$1,500/mo")').click();
    await expect(optimizer.locator('.super-cap-badge')).not.toHaveText('Over Cap');
    await expect(optimizer.locator('.super-cap-sub')).toContainText('Remaining Headroom: $100/yr');

    const maxCapChip = optimizer.locator('.super-preset-chip:has-text("Cap Limit ($1,508)")');
    await maxCapChip.click();
    await expect(maxCapChip).toHaveAttribute('aria-pressed', 'true');
    await expect(optimizer.locator('.super-cap-badge')).toHaveText('100% used');
    await expect(optimizer.locator('.super-cap-sub')).toContainText('Remaining Headroom: $4/yr');

    const amountInput = optimizer.locator('input[aria-label="Monthly salary sacrifice amount"]');
    await amountInput.fill('2000');
    await expect(optimizer.locator('.super-cap-label')).toContainText('$38,400 / $32,500 yr');
    await expect(optimizer.locator('.super-cap-badge')).toHaveText('Over Cap');
    await expect(optimizer.locator('.super-cap-badge')).toHaveClass(/over/);
    await expect(optimizer.locator('.super-note-warning')).toContainText(
      'Exceeds FY 2026–27 $32,500 concessional cap by $5,900/yr (Max $1,508/mo without exceeding cap).'
    );

    // Re-select $1,000/mo and click Apply to persist on Partner 1 (Alex)
    await preset1000.click();
    const applyBtn = optimizer.locator('.super-apply-btn');
    await expect(applyBtn).toHaveText('Apply $1,000/mo to Alex');
    await expect(applyBtn).toBeEnabled();
    await applyBtn.click();
    await expect(applyBtn).toHaveText('Applied ✓');

    // Switch to Salaries & Tax view and verify Partner 1 card reflects $1,000/mo pre-tax salary sacrifice
    await page
      .locator('[role="tablist"][aria-label="Income views"] button[role="tab"]:has-text("Salaries & Tax")')
      .click();
    const alexCard = page.locator('.partner-card').nth(0);
    const alexSacrificeInput = alexCard
      .locator('.super-config-box')
      .nth(1)
      .locator('input[type="number"]')
      .first();
    await expect(alexSacrificeInput).toHaveValue('1000');
    await expect(
      alexCard.locator('.partner-calc-summary .summary-row:has-text("Salary Sacrifice Super:")')
    ).toContainText('-$1,000 /mo');

    // Navigate to Overview and verify net cashflow (-$680/mo) and super (+$850/mo) updated
    await page.locator('.sidebar-nav-item:has-text("Overview")').click();
    const updatedCashflow = parseCurrency(await page.locator('.hero-hero-number').innerText());
    expect(baselineCashflow - updatedCashflow).toBe(680);

    const updatedSuperMonthly = parseCurrency(
      await superRow.locator('.flow-row-amount').innerText()
    );
    expect(updatedSuperMonthly - baselineSuperMonthly).toBe(850);
    await expect(superRow.locator('.flow-row-amount')).toHaveText('$2,900');
    await expect(superRow.locator('.flow-row-sub')).toContainText('$34,800 a year');

    // Reload page and confirm persistence in Overview & SuperOptimizer
    await page.reload();
    expect(parseCurrency(await page.locator('.hero-hero-number').innerText())).toBe(
      updatedCashflow
    );
    await expect(page.locator('.flow-row', { hasText: 'Super building' }).locator('.flow-row-amount')).toHaveText(
      '$2,900'
    );

    await page.locator('.sidebar-nav-item:has-text("Income")').click();
    await page
      .locator('[role="tablist"][aria-label="Income views"] button[role="tab"]:has-text("Super Estimator")')
      .click();
    await expect(optimizer.locator('input[aria-label="Monthly salary sacrifice amount"]')).toHaveValue(
      '1000'
    );
    await expect(optimizer.locator('.super-preset-chip:has-text("$1,000/mo")')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(optimizer.locator('.super-apply-btn')).toBeDisabled();

    const bodyText = await page.innerText('body');
    expect(bodyText).not.toContain('NaN');
    expect(bodyText).not.toContain('Infinity');
    expect(bodyText).not.toContain('undefined');
    expect(errors).toEqual([]);
  });

  test('V160-02: ScenarioEngine dual-partner toggle defaults to Sam, switches to Alex, applies Parental Leave, and adjusts slider cleanly', async ({
    page
  }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    const whatIfSection = page.locator('section[aria-label="What-If Scenario Stress Test"]');
    await expect(whatIfSection).toBeVisible();

    const partnerToggle = whatIfSection.locator('.scenario-partner-toggle');
    await expect(partnerToggle).toBeVisible();

    const alexToggle = partnerToggle.locator('.scenario-partner-btn:has-text("Alex")');
    const samToggle = partnerToggle.locator('.scenario-partner-btn:has-text("Sam")');

    // Sam is active by default
    await expect(samToggle).toHaveClass(/active/);
    await expect(samToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(alexToggle).toHaveAttribute('aria-pressed', 'false');
    await expect(whatIfSection.locator('.expenses-main-title')).toHaveText('What if Sam earned less?');
    await expect(
      whatIfSection.locator('input[aria-label="Sam\'s income reduction percentage"]')
    ).toHaveValue('50');

    // Switch partner toggle to Alex
    await alexToggle.click();
    await expect(alexToggle).toHaveClass(/active/);
    await expect(alexToggle).toHaveAttribute('aria-pressed', 'true');
    await expect(samToggle).toHaveAttribute('aria-pressed', 'false');
    await expect(whatIfSection.locator('.expenses-main-title')).toHaveText(
      'What if Alex earned less?'
    );

    const alexSlider = whatIfSection.locator(
      'input[aria-label="Alex\'s income reduction percentage"]'
    );
    await expect(alexSlider).toHaveValue('0');

    // Click Parental leave while Alex is selected
    await whatIfSection.locator('.cat-filter-btn:has-text("Parental leave")').click();

    const activePill = whatIfSection.locator('.saved-scenario-pill.active .saved-scenario-select');
    await expect(activePill).toHaveText('Alex Parental Leave');
    await expect(activePill).toHaveAttribute('aria-pressed', 'true');
    await expect(alexSlider).toHaveValue('50');
    await expect(whatIfSection).toContainText("Alex's income");
    await expect(whatIfSection).toContainText('−50%');

    const parentalLeaveLeftover = parseCurrency(
      await whatIfSection.locator('div:text-is("Left over each month") + div').innerText()
    );

    // Adjust slider reduction to 25% for Alex and verify live updates
    await alexSlider.fill('25');
    await expect(alexSlider).toHaveValue('25');
    await expect(whatIfSection).toContainText('−25%');
    await expect(activePill).toHaveText('Alex −25% Income');

    const quarterCutLeftover = parseCurrency(
      await whatIfSection.locator('div:text-is("Left over each month") + div').innerText()
    );
    expect(quarterCutLeftover).toBeGreaterThan(parentalLeaveLeftover);

    // Single income preset while Alex is targeted names Sam as the sole earner
    await whatIfSection.locator('.cat-filter-btn:has-text("Single income")').click();
    await expect(activePill).toHaveText('Single Income (Sam only)');
    await expect(alexSlider).toHaveValue('100');

    expect(errors).toEqual([]);
  });

  test('V160-03: Mobile 390x844 renders SuperOptimizer, ScenarioEngine partner toggle, and AssumptionsModal ($32,500 cap + 3 ATO links) with zero horizontal overflow', async ({
    page
  }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    // 1. Open AssumptionsModal via mobile tools menu and verify $32,500/yr cap + all 3 ATO links
    await page.locator('button.mobile-tools-btn').click();
    await page.locator('.mobile-tools-item:has-text("ATO Rates & Math")').click();

    const dialog = page.locator('[role="dialog"][aria-labelledby="assumptions-modal-title"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('$32,500/yr');

    const expectedLinks = [
      {
        text: 'Verify tax rates on official ATO website',
        href: 'https://www.ato.gov.au/tax-rates-and-codes/tax-rates-australian-residents'
      },
      {
        text: 'Verify HELP repayment thresholds on ATO website',
        href: 'https://www.ato.gov.au/tax-rates-and-codes/study-and-training-support-loans-rates-and-repayment-thresholds'
      },
      {
        text: 'Verify super concessional cap on ATO website',
        href: 'https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds/contributions-caps'
      }
    ];

    const allLinks = dialog.locator('.modal-links a.link-external');
    await expect(allLinks).toHaveCount(3);
    for (const item of expectedLinks) {
      const link = dialog.locator(`a.link-external:has-text("${item.text}")`);
      await expect(link).toHaveAttribute('href', item.href);
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }

    const modalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(modalOverflow).toBe(false);

    await page.locator('.modal-footer button:has-text("Got it, Back to App")').click();
    await expect(dialog).toHaveCount(0);

    // 2. Navigate to Income tab on mobile, switch to Super Estimator, and verify zero overflow
    await page.locator('.mobile-bottom-nav .mobile-nav-item:has-text("Income")').click();
    await page
      .locator('[role="tablist"][aria-label="Income views"] button[role="tab"]:has-text("Super Estimator")')
      .click();
    const optimizer = page.locator('section.super-optimizer-card');
    await expect(optimizer).toBeVisible();
    await optimizer.locator('.super-preset-chip:has-text("$1,000/mo")').click();
    await expect(optimizer.locator('.super-cap-badge')).toHaveText('81% used');

    const incomeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(incomeOverflow).toBe(false);

    // 3. Navigate to What-if tab on mobile and verify ScenarioEngine partner toggle renders without overflow
    await page.locator('.mobile-bottom-nav .mobile-nav-item:has-text("What-if")').click();
    const partnerToggle = page.locator('.scenario-partner-toggle');
    await expect(partnerToggle).toBeVisible();
    await partnerToggle.locator('.scenario-partner-btn:has-text("Alex")').click();
    await expect(page.locator('.expenses-main-title')).toHaveText('What if Alex earned less?');

    const scenarioOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(scenarioOverflow).toBe(false);

    expect(errors).toEqual([]);
  });
});
