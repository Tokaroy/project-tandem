import { test, expect } from '@playwright/test';

function parseCurrency(text) {
  const cleaned = text.replace(/[^0-9-]/g, '');
  return Number(cleaned);
}

test.describe('Project Tandem v1.4.0 Mortgage Rate Hike Stress-Tester Suite', () => {
  test('V140-01: Mortgage Rate Hike Stress-Tester updates live shock metrics and applies scenario pill with exact buffer reduction', async ({
    page
  }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Record baseline monthly leftover from Overview before switching to What-if
    const baselineLeftoverText = await page.locator('.hero-hero-number').innerText();
    const baselineLeftover = parseCurrency(baselineLeftoverText);
    expect(Number.isFinite(baselineLeftover)).toBe(true);
    expect(baselineLeftover).toBeGreaterThan(0);

    // Navigate to What-If Scenarios and open the Rate Hike tool tab
    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    const whatIfSection = page.locator('section[aria-label="What-If Scenario Stress Test"]');
    await expect(whatIfSection).toBeVisible();
    await whatIfSection
      .locator('[role="tablist"][aria-label="What-If scenario tools"] button[role="tab"]:has-text("Rate Hike")')
      .click();

    // Verify .mortgage-stress-card renders cleanly with default +1.00% selection
    const stressCard = whatIfSection.locator('.mortgage-stress-card');
    await expect(stressCard).toBeVisible();
    await expect(
      stressCard.locator('.mortgage-stress-title:has-text("Mortgage Rate Hike Stress-Tester")')
    ).toBeVisible();

    const chip100 = stressCard.locator('.mortgage-hike-chip', { hasText: '+1.00%' });
    await expect(chip100).toHaveAttribute('aria-pressed', 'true');

    // Update loan balance to $800,000 and select +2.00% preset chip
    const balanceInput = stressCard.locator('input[aria-label="Mortgage loan balance"]');
    await balanceInput.fill('800000');

    const chip200 = stressCard.locator('.mortgage-hike-chip', { hasText: '+2.00%' });
    await chip200.click();
    await expect(chip200).toHaveAttribute('aria-pressed', 'true');
    await expect(chip100).toHaveAttribute('aria-pressed', 'false');
    await expect(stressCard.locator('.mortgage-rate-pill')).toHaveText('+2.00% shock');

    // Assert live Current, Stressed, Monthly Shock & Annual Impact values update accurately
    // $800,000 over 25 yrs: 6.25% -> $5,277/mo, 8.25% -> $6,308/mo, shock -> +$1,030/mo (+$12,363/yr)
    const metricBoxes = stressCard.locator('.mortgage-metric-box');
    await expect(metricBoxes.nth(0)).toContainText('Current (6.25%)');
    await expect(metricBoxes.nth(0)).toContainText('$5,277/mo');
    await expect(metricBoxes.nth(1)).toContainText('Stressed (8.25%)');
    await expect(metricBoxes.nth(1)).toContainText('$6,308/mo');
    await expect(metricBoxes.nth(2)).toContainText('Monthly Shock');
    await expect(metricBoxes.nth(2)).toContainText('+$1,030/mo');
    await expect(metricBoxes.nth(3)).toContainText('Annual Impact');
    await expect(metricBoxes.nth(3)).toContainText('+$12,363/yr');

    // Apply +2.00% Hike as Scenario
    const applyBtn = stressCard.locator('button:has-text("Apply +2.00% Hike as Scenario")');
    await expect(applyBtn).toBeEnabled();
    await applyBtn.click();

    // Confirm new saved scenario pill becomes active
    const newPill = whatIfSection.locator('.saved-scenario-pill:has-text("Mortgage +2.00%")');
    await expect(newPill).toBeVisible();
    await expect(newPill).toHaveClass(/active/);
    await expect(newPill.locator('.saved-scenario-select')).toHaveAttribute('aria-pressed', 'true');

    // Confirm What-If leftover monthly buffer decreases by exact monthly shock ($1,030)
    const stressedLeftoverText = await whatIfSection
      .locator('div:text-is("Left over each month") + div')
      .innerText();
    const stressedLeftover = parseCurrency(stressedLeftoverText);
    expect(baselineLeftover - stressedLeftover).toBe(1030);

    await expect(whatIfSection).toContainText('−$1,030 vs your normal month');
    expect(errors).toEqual([]);
  });

  test('V140-02: Zero loan balance disables Apply button and mobile layout renders stress-tester without overflow', async ({
    page
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    await page.locator('.mobile-bottom-nav .mobile-nav-item:has-text("What-if")').click();
    await page
      .locator('[role="tablist"][aria-label="What-If scenario tools"] button[role="tab"]:has-text("Rate Hike")')
      .click();
    const stressCard = page.locator('.mortgage-stress-card');
    await expect(stressCard).toBeVisible();

    const applyBtn = stressCard.locator('.mortgage-apply-btn');
    await expect(applyBtn).toBeEnabled();

    // Setting balance to 0 yields $0 shock and disables Apply button
    await stressCard.locator('input[aria-label="Mortgage loan balance"]').fill('0');
    await expect(stressCard.locator('.mortgage-metric-shock')).toHaveText('+$0/mo');
    await expect(applyBtn).toBeDisabled();

    // Verify no horizontal overflow on 390px mobile viewport
    const hasHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(hasHorizontalOverflow).toBe(false);
  });
});
