import { test, expect } from '@playwright/test';

function parseCurrency(text) {
  const cleaned = text.replace(/[^0-9-]/g, '');
  return Number(cleaned);
}

test.describe('Project Tandem v1.9.0 — Tactile Cockpit Redesign E2E Suite', () => {
  test('V190-01: Desktop (1280x800) 2-column Bento grid, interactive Savings Goal slider & chips, What-If 3-tool switcher, and Income 2-view switcher with zero external requests', async ({
    page
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    const recordedRequests = [];

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });
    page.on('request', (req) => {
      recordedRequests.push({
        url: req.url(),
        resourceType: req.resourceType()
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    const localOrigin = new URL(page.url()).origin;

    // 1. Desktop 2-column Bento grid renders side-by-side and hides mobile-only switcher
    const primaryCol = page.locator('.overview-bento-primary');
    const secondaryCol = page.locator('.overview-bento-secondary');
    await expect(primaryCol).toBeVisible();
    await expect(secondaryCol).toBeVisible();
    await expect(page.locator('.overview-mobile-switcher')).toBeHidden();

    const primaryBox = await primaryCol.boundingBox();
    const secondaryBox = await secondaryCol.boundingBox();
    expect(primaryBox).not.toBeNull();
    expect(secondaryBox).not.toBeNull();
    expect(secondaryBox.x).toBeGreaterThanOrEqual(primaryBox.x + primaryBox.width - 2);
    expect(Math.abs(primaryBox.y - secondaryBox.y)).toBeLessThan(20);

    // 2. Savings Goal quick chips ($1k, Max) & slider update ring + target input live
    const bufferAmount = parseCurrency(await page.locator('.hero-hero-number').innerText());
    expect(bufferAmount).toBeGreaterThan(1500);
    const expectedMaxFundable = Math.floor(bufferAmount / 50) * 50;

    const targetInput = page.locator('input[aria-label="Monthly savings target"]');
    const targetSlider = page.locator('input[aria-label="Adjust monthly savings target slider"]');
    const chipGroup = page.locator('.hero-goal-chips[aria-label="Quick savings goal presets"]');
    const chip1k = chipGroup.locator('button:has-text("$1k")');
    const chipMax = chipGroup.locator('button:has-text("Max")');

    await chip1k.click();
    await expect(chip1k).toHaveAttribute('aria-pressed', 'true');
    await expect(targetInput).toHaveValue('1000');
    await expect(targetSlider).toHaveValue('1000');
    await expect(page.locator('.ring-pct-number')).toHaveText('100%');
    await expect(page.locator('.ring-pct-label')).toHaveText('target hit');

    await chipMax.click();
    await expect(chipMax).toHaveAttribute('aria-pressed', 'true');
    await expect(chip1k).toHaveAttribute('aria-pressed', 'false');
    await expect(targetInput).toHaveValue(String(expectedMaxFundable));
    await expect(targetSlider).toHaveValue(String(expectedMaxFundable));
    await expect(page.locator('.ring-pct-number')).toHaveText('100%');

    // Drag/fill slider above buffer so ring drops below 100% and badge updates live
    const sliderMax = Number(await targetSlider.getAttribute('max'));
    const aboveBuffer = Math.min(sliderMax, expectedMaxFundable + 500);
    if (aboveBuffer > bufferAmount) {
      await targetSlider.fill(String(aboveBuffer));
      await expect(targetInput).toHaveValue(String(aboveBuffer));
      await expect(page.locator('.ring-pct-label')).toHaveText('of target');
      await expect(page.locator('.hero-target-badge')).toHaveCount(0);
    }

    // Restore via slider to $500 and verify chip + ring sync
    await targetSlider.fill('500');
    await expect(targetInput).toHaveValue('500');
    await expect(chipGroup.locator('button:has-text("$500")')).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.ring-pct-number')).toHaveText('100%');
    await expect(page.locator('.hero-target-badge')).toBeVisible();

    // 3. Couple Momentum "Open Super Optimizer" CTA jumps directly to Income -> Super Optimizer
    await page.locator('.momentum-next-btn:has-text("Open Super Optimizer")').click();
    const incomeTabs = page.locator('[role="tablist"][aria-label="Income views"]');
    await expect(incomeTabs).toBeVisible();
    await expect(incomeTabs.locator('button[role="tab"]:has-text("Super Optimizer")')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.locator('section.super-optimizer-card')).toBeVisible();
    await expect(page.locator('.partners-grid')).toHaveCount(0);

    // 4. Income 2-view switcher toggles cleanly between Super Optimizer and Salaries & Tax
    await incomeTabs.locator('button[role="tab"]:has-text("Salaries & Tax")').click();
    await expect(incomeTabs.locator('button[role="tab"]:has-text("Salaries & Tax")')).toHaveAttribute(
      'aria-selected',
      'true'
    );
    await expect(page.locator('.partners-grid')).toBeVisible();
    await expect(page.locator('section.super-optimizer-card')).toHaveCount(0);

    await incomeTabs.locator('button[role="tab"]:has-text("Super Optimizer")').click();
    await expect(page.locator('section.super-optimizer-card')).toBeVisible();

    // 5. What-If 3-tool switcher (Life & Income / Rate Hike / Property Planner)
    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    const whatIfSection = page.locator('section[aria-label="What-If Scenario Stress Test"]');
    const toolTabs = whatIfSection.locator('[role="tablist"][aria-label="What-If scenario tools"]');
    const lifeTab = toolTabs.locator('button[role="tab"]:has-text("Life & Income")');
    const rateHikeTab = toolTabs.locator('button[role="tab"]:has-text("Rate Hike")');
    const propertyTab = toolTabs.locator('button[role="tab"]:has-text("Property Planner")');

    await expect(lifeTab).toHaveAttribute('aria-selected', 'true');
    await expect(whatIfSection.locator('.scenario-partner-toggle')).toBeVisible();
    await expect(whatIfSection.locator('.mortgage-stress-card')).toHaveCount(0);
    await expect(whatIfSection.locator('.property-planner-card')).toHaveCount(0);

    await rateHikeTab.click();
    await expect(rateHikeTab).toHaveAttribute('aria-selected', 'true');
    await expect(whatIfSection.locator('.expenses-main-title')).toHaveText('Mortgage Rate Hike Shock');
    await expect(whatIfSection.locator('.mortgage-stress-card')).toBeVisible();
    await expect(whatIfSection.locator('.scenario-partner-toggle')).toHaveCount(0);

    await propertyTab.click();
    await expect(propertyTab).toHaveAttribute('aria-selected', 'true');
    await expect(whatIfSection.locator('.expenses-main-title')).toHaveText(
      'Property Stamp Duty Planner'
    );
    await expect(whatIfSection.locator('.property-planner-card')).toBeVisible();
    await expect(whatIfSection.locator('.mortgage-stress-card')).toHaveCount(0);

    // Applying a Property Plan automatically switches back to Life & Income with active scenario pill
    await whatIfSection.locator('.property-planner-card .property-apply-btn').click();
    await expect(lifeTab).toHaveAttribute('aria-selected', 'true');
    await expect(whatIfSection.locator('.scenario-partner-toggle')).toBeVisible();
    await expect(whatIfSection.locator('.saved-scenario-pill.active')).toBeVisible();

    // 6. Zero external network calls and zero runtime errors
    const externalFetchOrXhr = recordedRequests.filter(
      (req) =>
        (req.resourceType === 'fetch' || req.resourceType === 'xhr') &&
        new URL(req.url).origin !== localOrigin
    );
    expect(externalFetchOrXhr).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);

    const bodyText = await page.innerText('body');
    expect(bodyText).not.toContain('NaN');
    expect(bodyText).not.toContain('Infinity');
    expect(bodyText).not.toContain('undefined');
  });

  test('V190-02: Mobile (390x844) Overview 3-pill switcher renders compact panels with zero horizontal overflow, and What-If / Income switchers have zero overflow', async ({
    page
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    const mobileSwitcher = page.locator('.overview-mobile-switcher[aria-label="Overview sections"]');
    await expect(mobileSwitcher).toBeVisible();

    const cashflowTab = mobileSwitcher.locator('button[role="tab"]:has-text("Cashflow")');
    const insightsTab = mobileSwitcher.locator('button[role="tab"]:has-text("Insights")');
    const winsTab = mobileSwitcher.locator('button[role="tab"]:has-text("Wins")');

    // Default Cashflow panel active, others hidden, compact height & zero overflow
    await expect(cashflowTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.cashflow-flow-list')).toBeVisible();
    await expect(page.locator('.context-intel-card')).toBeHidden();
    await expect(page.locator('.momentum-card')).toBeHidden();

    const cashflowMetrics = await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      scrollHeight: document.documentElement.scrollHeight
    }));
    expect(cashflowMetrics.overflow).toBe(false);
    expect(cashflowMetrics.scrollHeight).toBeLessThan(1250);

    // Quick chip interaction on mobile updates savings target without overflow
    await page.locator('.hero-goal-chips button:has-text("$1k")').click();
    await expect(page.locator('input[aria-label="Monthly savings target"]')).toHaveValue('1000');

    // Switch to Insights panel
    await insightsTab.click();
    await expect(insightsTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.context-intel-card')).toBeVisible();
    await expect(page.locator('.cashflow-flow-list')).toBeHidden();
    await expect(page.locator('.momentum-card')).toBeHidden();

    const insightsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(insightsOverflow).toBe(false);

    // Switch to Wins panel
    await winsTab.click();
    await expect(winsTab).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('.momentum-card')).toBeVisible();
    await expect(page.locator('.cashflow-flow-list')).toBeHidden();
    await expect(page.locator('.context-intel-card')).toBeHidden();

    const winsOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(winsOverflow).toBe(false);

    // What-If 3-tool switcher on mobile -> zero overflow across all 3 views
    await page.locator('.mobile-bottom-nav .mobile-nav-item:has-text("What-if")').click();
    const toolTabs = page.locator('[role="tablist"][aria-label="What-If scenario tools"]');
    await expect(toolTabs).toBeVisible();

    for (const label of ['Life & Income', 'Rate Hike', 'Property Planner']) {
      await toolTabs.locator(`button[role="tab"]:has-text("${label}")`).click();
      await expect(toolTabs.locator(`button[role="tab"]:has-text("${label}")`)).toHaveAttribute(
        'aria-selected',
        'true'
      );
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `Mobile overflow on What-If tool "${label}"`).toBe(false);
    }

    // Income 2-view switcher on mobile -> zero overflow across both views
    await page.locator('.mobile-bottom-nav .mobile-nav-item:has-text("Income")').click();
    const incomeTabs = page.locator('[role="tablist"][aria-label="Income views"]');
    await expect(incomeTabs).toBeVisible();

    for (const label of ['Salaries & Tax', 'Super Optimizer']) {
      await incomeTabs.locator(`button[role="tab"]:has-text("${label}")`).click();
      await expect(incomeTabs.locator(`button[role="tab"]:has-text("${label}")`)).toHaveAttribute(
        'aria-selected',
        'true'
      );
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(overflow, `Mobile overflow on Income view "${label}"`).toBe(false);
    }

    const bodyText = await page.innerText('body');
    expect(bodyText).not.toContain('NaN');
    expect(bodyText).not.toContain('Infinity');
    expect(bodyText).not.toContain('undefined');
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
