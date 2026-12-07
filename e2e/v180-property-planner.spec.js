import { test, expect } from '@playwright/test';

function parseCurrency(text) {
  const cleaned = text.replace(/[^0-9-]/g, '');
  return Number(cleaned);
}

async function assertMobileBarZeroClipping(
  page,
  { vp, tabLabel, containerSelector, childSelector, exactCount, minCount }
) {
  const container = page.locator(containerSelector);
  await expect(
    container,
    `${vp.label} (${vp.width}px) ${tabLabel}: missing ${containerSelector}`
  ).toBeVisible();
  await container.scrollIntoViewIfNeeded();

  const containerBox = await container.boundingBox();
  expect(
    containerBox,
    `${vp.label} (${vp.width}px) ${tabLabel}: ${containerSelector} boundingBox`
  ).not.toBeNull();
  expect(
    containerBox.width,
    `${vp.label} (${vp.width}px) ${tabLabel}: ${containerSelector} width > 0`
  ).toBeGreaterThan(0);
  expect(
    containerBox.x,
    `${vp.label} (${vp.width}px) ${tabLabel}: ${containerSelector} left >= 0`
  ).toBeGreaterThanOrEqual(0);
  expect(
    containerBox.x + containerBox.width,
    `${vp.label} (${vp.width}px) ${tabLabel}: ${containerSelector} right <= viewport`
  ).toBeLessThanOrEqual(vp.width);

  const children = container.locator(childSelector);
  const childCount = await children.count();
  if (typeof exactCount === 'number') {
    expect(
      childCount,
      `${vp.label} (${vp.width}px) ${tabLabel}: ${childSelector} exact count`
    ).toBe(exactCount);
  }
  if (typeof minCount === 'number') {
    expect(
      childCount,
      `${vp.label} (${vp.width}px) ${tabLabel}: ${childSelector} min count`
    ).toBeGreaterThanOrEqual(minCount);
  }

  for (let i = 0; i < childCount; i += 1) {
    const child = children.nth(i);
    await expect(
      child,
      `${vp.label} (${vp.width}px) ${tabLabel}: ${childSelector}[${i}] visible`
    ).toBeVisible();
    const box = await child.boundingBox();
    expect(
      box,
      `${vp.label} (${vp.width}px) ${tabLabel}: ${childSelector}[${i}] boundingBox`
    ).not.toBeNull();
    expect(
      box.width,
      `${vp.label} (${vp.width}px) ${tabLabel}: ${childSelector}[${i}] width > 0`
    ).toBeGreaterThan(0);
    expect(
      box.height,
      `${vp.label} (${vp.width}px) ${tabLabel}: ${childSelector}[${i}] height >= 36`
    ).toBeGreaterThanOrEqual(35.5);
    expect(
      box.x,
      `${vp.label} (${vp.width}px) ${tabLabel}: ${childSelector}[${i}] left inside container`
    ).toBeGreaterThanOrEqual(containerBox.x - 1);
    expect(
      box.x + box.width,
      `${vp.label} (${vp.width}px) ${tabLabel}: ${childSelector}[${i}] right inside container`
    ).toBeLessThanOrEqual(containerBox.x + containerBox.width + 1);
    expect(
      box.x,
      `${vp.label} (${vp.width}px) ${tabLabel}: ${childSelector}[${i}] left >= 0`
    ).toBeGreaterThanOrEqual(0);
    expect(
      box.x + box.width,
      `${vp.label} (${vp.width}px) ${tabLabel}: ${childSelector}[${i}] right <= viewport`
    ).toBeLessThanOrEqual(vp.width);
  }

  const domReport = await container.evaluate((el, selector) => {
    const cRect = el.getBoundingClientRect();
    const style = getComputedStyle(el);
    const buttons = Array.from(el.querySelectorAll(selector)).map((btn) => {
      const bRect = btn.getBoundingClientRect();
      const spans = Array.from(btn.querySelectorAll('span')).map((sp) => {
        const sRect = sp.getBoundingClientRect();
        return {
          text: sp.textContent?.trim() || '',
          scrollWidth: sp.scrollWidth,
          clientWidth: sp.clientWidth,
          width: sRect.width
        };
      });
      return {
        text: btn.textContent?.trim() || '',
        scrollWidth: btn.scrollWidth,
        clientWidth: btn.clientWidth,
        width: bRect.width,
        left: bRect.left,
        right: bRect.right,
        spans
      };
    });
    return {
      overflowX: style.overflowX,
      scrollWidth: el.scrollWidth,
      clientWidth: el.clientWidth,
      rect: { left: cRect.left, right: cRect.right },
      buttons
    };
  }, childSelector);

  expect(
    domReport.overflowX,
    `${vp.label} (${vp.width}px) ${tabLabel}: ${containerSelector} overflowX should not scroll`
  ).not.toBe('auto');
  expect(domReport.overflowX).not.toBe('scroll');
  expect(
    domReport.scrollWidth,
    `${vp.label} (${vp.width}px) ${tabLabel}: ${containerSelector} scrollWidth (${domReport.scrollWidth}) <= clientWidth + 1 (${domReport.clientWidth + 1})`
  ).toBeLessThanOrEqual(domReport.clientWidth + 1);

  for (const btn of domReport.buttons) {
    const tag = `${vp.label} (${vp.width}px) ${tabLabel} "${btn.text}"`;
    expect(btn.width, `${tag}: rect.width > 0`).toBeGreaterThan(0);
    expect(btn.left, `${tag}: rect.left >= container.left - 1`).toBeGreaterThanOrEqual(
      domReport.rect.left - 1
    );
    expect(btn.right, `${tag}: rect.right <= container.right + 1`).toBeLessThanOrEqual(
      domReport.rect.right + 1
    );
    expect(btn.left, `${tag}: rect.left >= 0`).toBeGreaterThanOrEqual(0);
    expect(btn.right, `${tag}: rect.right <= viewportWidth`).toBeLessThanOrEqual(vp.width);
    expect(
      btn.scrollWidth,
      `${tag}: btn.scrollWidth (${btn.scrollWidth}) <= btn.clientWidth + 1 (${btn.clientWidth + 1})`
    ).toBeLessThanOrEqual(btn.clientWidth + 1);

    for (const sp of btn.spans) {
      expect(sp.width, `${tag} span "${sp.text}": width > 0`).toBeGreaterThan(0);
      expect(
        sp.scrollWidth,
        `${tag} span "${sp.text}": span.scrollWidth (${sp.scrollWidth}) <= span.clientWidth + 1 (${sp.clientWidth + 1})`
      ).toBeLessThanOrEqual(sp.clientWidth + 1);
    }
  }
}

test.describe('Project Tandem v1.8.0 — 8-State Property Purchase & Stamp Duty Planner E2E Suite', () => {
  test('V180-01: Desktop (1280x800) PropertyPlanner 8-state duty, FHG LMI waiver, scenario replacement, and Assumptions/About disclosures with zero external requests', async ({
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
    const localOrigin = new URL(page.url()).origin;

    // Record baseline Overview monthly leftover and outgoing total before switching tabs
    const baselineLeftover = parseCurrency(await page.locator('.hero-hero-number').innerText());
    const baselineExpenses = parseCurrency(
      await page.locator('.flow-row', { hasText: 'Going out' }).locator('.flow-row-amount').innerText()
    );
    expect(Number.isFinite(baselineLeftover)).toBe(true);
    expect(baselineExpenses).toBeGreaterThan(0);

    // Navigate to What-if tab, open Property Planner tool, and verify .property-planner-card renders
    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    const whatIfSection = page.locator('section[aria-label="What-If Scenario Stress Test"]');
    await whatIfSection
      .locator('[role="tablist"][aria-label="What-If scenario tools"] button[role="tab"]:has-text("Property Planner")')
      .click();
    const planner = whatIfSection.locator('.property-planner-card');
    await expect(planner).toBeVisible();
    await expect(planner.locator('.property-planner-title')).toHaveText(
      'Property Purchase & Stamp Duty Planner'
    );
    await expect(planner.locator('.compliance-estimate-note[role="note"]')).toBeVisible();

    const stateGroup = planner.locator('[aria-label="State or territory"]');
    const buyerGroup = planner.locator('[aria-label="Buyer profile"]');
    const propertyTypeGroup = planner.locator('[aria-label="Property type"]');
    const priceInput = planner.locator('input[aria-label="Property purchase price"]');
    const metricBoxes = planner.locator('.property-metric-box');

    // 1. NSW First Home Buyer: $650k quick preset -> $0 exempt, $800k -> $0 exempt, $900k -> $19,594 tapered
    await expect(stateGroup.locator('button:has-text("NSW")')).toHaveAttribute('aria-pressed', 'true');
    await expect(buyerGroup.locator('button:has-text("First Home Buyer")')).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    await planner.locator('[aria-label="Property price presets"] button:has-text("$650k")').click();
    await expect(priceInput).toHaveValue('650000');
    await expect(metricBoxes.nth(0)).toContainText('Stamp Duty (NSW)');
    await expect(metricBoxes.nth(0)).toContainText('$0');

    await priceInput.fill('800000');
    await expect(metricBoxes.nth(0)).toContainText('$0');
    await expect(metricBoxes.nth(0)).toContainText('Exempt · Saves $30,187');

    await priceInput.fill('900000');
    await expect(metricBoxes.nth(0)).toContainText('$19,594');
    await expect(metricBoxes.nth(0)).toContainText('Saves $15,093');

    // 2. QLD FHB New Home -> $0 uncapped with 1 May 2025 note
    await stateGroup.locator('button:has-text("QLD")').click();
    await propertyTypeGroup.locator('button:has-text("New Home")').click();
    await expect(metricBoxes.nth(0)).toContainText('Stamp Duty (QLD)');
    await expect(metricBoxes.nth(0)).toContainText('$0');
    await expect(planner.locator('.property-info-note')).toContainText('1 May 2025');

    // 3. ACT FHB -> $0 uncapped HBCS
    await stateGroup.locator('button:has-text("ACT")').click();
    await expect(metricBoxes.nth(0)).toContainText('Stamp Duty (ACT)');
    await expect(metricBoxes.nth(0)).toContainText('$0');
    await expect(planner.locator('.property-concession-meta')).toContainText(
      'ACT Home Buyer Concession Scheme'
    );

    // 4. Switch to NSW Established $800k @ 10% deposit -> LMI shown, then waived via First Home Guarantee
    await stateGroup.locator('button:has-text("NSW")').click();
    await propertyTypeGroup.locator('button:has-text("Established")').click();
    await priceInput.fill('800000');
    await planner.locator('[aria-label="Deposit percentage presets"] button:has-text("10%")').click();

    await expect(metricBoxes.nth(2)).toContainText('$735,480');
    await expect(metricBoxes.nth(2)).toContainText('90.0% LVR · +$15,480 LMI');
    await expect(metricBoxes.nth(3)).toContainText('$4,528/mo');

    const fhgRow = planner.locator('.property-fhg-row');
    await expect(fhgRow).toBeVisible();
    const fhgBtn = fhgRow.locator('button');
    await expect(fhgBtn).toHaveAttribute('aria-pressed', 'false');
    await fhgBtn.click();
    await expect(fhgBtn).toHaveAttribute('aria-pressed', 'true');
    await expect(fhgBtn).toHaveText('Applied (LMI $0)');

    // Base loan $720,000 @ 6.25% 30 yrs = $4,433/mo; APRA +3% (9.25%) = $5,923/mo
    await expect(metricBoxes.nth(2)).toContainText('$720,000');
    await expect(metricBoxes.nth(2)).toContainText('90.0% LVR · LMI waived (FHG)');
    await expect(metricBoxes.nth(3)).toContainText('$4,433/mo');
    await expect(metricBoxes.nth(3)).toContainText('APRA +3%: $5,923/mo');
    await expect(planner).toContainText('replaces $3,800/mo rent/mortgage');

    // 5. Apply Purchase as What-If Scenario and verify exact replacement delta (-$633/mo vs baseline)
    const applyBtn = planner.locator('.property-apply-btn');
    await expect(applyBtn).toBeEnabled();
    await applyBtn.click();

    const activePill = whatIfSection.locator('.saved-scenario-pill.active');
    await expect(activePill).toBeVisible();
    await expect(activePill.locator('.saved-scenario-select')).toHaveText('NSW $800,000 (10% dep)');
    await expect(activePill.locator('.saved-scenario-select')).toHaveAttribute('aria-pressed', 'true');

    // Replaces $3,800/mo Rent/Mortgage with $4,433/mo mortgage while preserving $400/mo Utilities (+$633 expenses -> -$633 leftover)
    const scenarioLeftover = parseCurrency(
      await whatIfSection.locator('div:text-is("Left over each month") + div').innerText()
    );
    const scenarioExpenses = parseCurrency(
      await whatIfSection.locator('.flow-row', { hasText: 'Going out' }).locator('span').nth(1).innerText()
    );
    expect(baselineLeftover - scenarioLeftover).toBe(633);
    expect(scenarioExpenses - baselineExpenses).toBe(633);
    await expect(whatIfSection).toContainText('−$633 vs your normal month');

    // 6. Verify AssumptionsModal Section 5 & all 8 state revenue office links
    await page.locator('.sidebar-meta-btn:has-text("ATO Rates & Math")').click();
    const assumptionsDialog = page.locator('[role="dialog"][aria-labelledby="assumptions-modal-title"]');
    await expect(assumptionsDialog).toBeVisible();
    await expect(assumptionsDialog).toContainText(
      '5. Australian Property Stamp Duty & LVR Assumptions (FY 2026–27)'
    );
    await expect(assumptionsDialog).toContainText('80% LVR');
    await expect(assumptionsDialog).toContainText('3.65%');
    await expect(assumptionsDialog).toContainText('+3.0%');

    const expectedOffices = [
      'Revenue NSW',
      'State Revenue Office Victoria',
      'Queensland Revenue Office',
      'RevenueWA',
      'RevenueSA',
      'State Revenue Office Tasmania',
      'ACT Revenue Office',
      'Territory Revenue Office (NT)'
    ];
    for (const office of expectedOffices) {
      const link = assumptionsDialog.locator(`a.link-external:has-text("${office}")`);
      await expect(link).toBeVisible();
      await expect(link).toHaveAttribute('target', '_blank');
      await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
    }

    await page.keyboard.press('Escape');
    await expect(assumptionsDialog).toHaveCount(0);

    // 7. Verify AboutModal updated feature copy
    await page.locator('.sidebar-status-btn').click();
    const aboutModal = page.locator('.about-modal');
    await expect(aboutModal).toBeVisible();
    await expect(aboutModal).toContainText('Live What-If, Mortgage & Property Planner');
    await expect(aboutModal).toContainText(
      'Model FY 2026–27 stamp duty across all 8 states, rate hikes & parental leave.'
    );
    await page.keyboard.press('Escape');
    await expect(aboutModal).toHaveCount(0);

    const externalFetchOrXhr = recordedRequests.filter(
      (req) =>
        (req.resourceType === 'fetch' || req.resourceType === 'xhr') &&
        new URL(req.url).origin !== localOrigin
    );
    expect(externalFetchOrXhr).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('V180-02: Mobile (390x844 and 412x915) renders all 4 tabs and PropertyPlanner with zero overflow, handles Investor mode and $0 price guard cleanly', async ({
    page
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const viewports = [
      { label: 'iPhone 14/15', width: 390, height: 844 },
      { label: 'Pixel 10 Pro', width: 412, height: 915 }
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.evaluate(() => localStorage.clear());
      await page.reload();

      // Record baseline monthly leftover on Month tab
      await expect(page.locator('.hero-hero-number')).toBeVisible();
      const baselineLeftover = parseCurrency(await page.locator('.hero-hero-number').innerText());

      const mobileBarChecks = {
        Month: [
          {
            containerSelector: '.copilot-tabs-bar[aria-label="Household intelligence views"]',
            childSelector: '.copilot-tab-btn',
            exactCount: 5
          }
        ],
        Income: [
          {
            containerSelector: '.super-preset-row[aria-label="Monthly sacrifice presets"]',
            childSelector: '.super-preset-chip',
            minCount: 5
          }
        ],
        Spending: [
          {
            containerSelector: 'section[aria-label="Household Spending"] .category-filter-row',
            childSelector: '.cat-filter-btn',
            exactCount: 4
          }
        ],
        'What-if': [
          {
            containerSelector: '.mortgage-hike-chips[aria-label="Rate hike presets"]',
            childSelector: '.mortgage-hike-chip',
            exactCount: 7
          },
          {
            containerSelector: 'section[aria-label="What-If Scenario Stress Test"] .category-filter-row',
            childSelector: '.cat-filter-btn',
            exactCount: 3
          }
        ]
      };

      // Check zero horizontal overflow and zero bar/button clipping across all 4 mobile navigation tabs
      for (const tabLabel of ['Month', 'Income', 'Spending', 'What-if']) {
        await page.locator(`.mobile-bottom-nav .mobile-nav-item:has-text("${tabLabel}")`).click();
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > document.documentElement.clientWidth
        );
        expect(hasOverflow, `${vp.label} (${vp.width}px) overflow on tab ${tabLabel}`).toBe(false);

        if (tabLabel === 'Month') {
          await page.locator('button.calm-disclosure-toggle').click();
        }
        if (tabLabel === 'Income') {
          await page
            .locator('[role="tablist"][aria-label="Income views"] button[role="tab"]:has-text("Super Estimator")')
            .click();
        }

        for (const barCheck of mobileBarChecks[tabLabel]) {
          if (barCheck.containerSelector.includes('mortgage-hike-chips')) {
            await page
              .locator('[role="tablist"][aria-label="What-If scenario tools"] button[role="tab"]:has-text("Rate Hike")')
              .click();
          } else if (barCheck.containerSelector.includes('What-If Scenario Stress Test')) {
            await page
              .locator('[role="tablist"][aria-label="What-If scenario tools"] button[role="tab"]:has-text("Life & Income")')
              .click();
          }
          await assertMobileBarZeroClipping(page, { vp, tabLabel, ...barCheck });
        }

        if (tabLabel === 'Month') {
          const copilotBtns = page.locator(
            '.copilot-tabs-bar[aria-label="Household intelligence views"] .copilot-tab-btn'
          );
          for (let tabIdx = 1; tabIdx < 5; tabIdx += 1) {
            await copilotBtns.nth(tabIdx).click();
            const copilotOverflow = await page.evaluate(
              () => document.documentElement.scrollWidth > document.documentElement.clientWidth
            );
            expect(
              copilotOverflow,
              `${vp.label} (${vp.width}px) overflow on copilot tab index ${tabIdx}`
            ).toBe(false);
            await assertMobileBarZeroClipping(page, {
              vp,
              tabLabel: `Month (copilot tab #${tabIdx + 1})`,
              containerSelector: '.copilot-tabs-bar[aria-label="Household intelligence views"]',
              childSelector: '.copilot-tab-btn',
              exactCount: 5
            });
          }
          await copilotBtns.first().click();
        }

        if (tabLabel === 'Income') {
          await page
            .locator('.super-preset-row[aria-label="Monthly sacrifice presets"] .super-preset-chip')
            .last()
            .click();
          await assertMobileBarZeroClipping(page, {
            vp,
            tabLabel: 'Income (Cap Limit active)',
            containerSelector: '.super-preset-row[aria-label="Monthly sacrifice presets"]',
            childSelector: '.super-preset-chip',
            minCount: 5
          });
        }

        if (tabLabel === 'Spending') {
          const firstLegendBtn = page.locator('.donut-legend-grid .legend-item').first();
          await expect(firstLegendBtn).toBeVisible();
          await firstLegendBtn.click();
          await assertMobileBarZeroClipping(page, {
            vp,
            tabLabel: 'Spending (active category chip)',
            containerSelector: 'section[aria-label="Household Spending"] .category-filter-row',
            childSelector: '.cat-filter-btn',
            exactCount: 5
          });
          await page.locator('section[aria-label="Household Spending"] .cat-filter-btn').last().click();
        }

        if (tabLabel === 'What-if') {
          await page
            .locator('[role="tablist"][aria-label="What-If scenario tools"] button[role="tab"]:has-text("Rate Hike")')
            .click();
          await page
            .locator('.mortgage-hike-chips[aria-label="Rate hike presets"] .mortgage-hike-chip')
            .last()
            .click();
          await assertMobileBarZeroClipping(page, {
            vp,
            tabLabel: 'What-if (+3.00% active)',
            containerSelector: '.mortgage-hike-chips[aria-label="Rate hike presets"]',
            childSelector: '.mortgage-hike-chip',
            exactCount: 7
          });
          await page
            .locator(
              '.mortgage-hike-chips[aria-label="Rate hike presets"] .mortgage-hike-chip:has-text("+1.00%")'
            )
            .click();
        }
      }

      const whatIfSection = page.locator('section[aria-label="What-If Scenario Stress Test"]');
      await whatIfSection
        .locator('[role="tablist"][aria-label="What-If scenario tools"] button[role="tab"]:has-text("Property Planner")')
        .click();
      const planner = whatIfSection.locator('.property-planner-card');
      await expect(planner).toBeVisible();

      const plannerBox = await planner.boundingBox();
      expect(plannerBox).not.toBeNull();
      expect(plannerBox.width).toBeLessThanOrEqual(vp.width);

      // Test Investor mode on NSW $800,000 @ 20% deposit ($640,000 loan -> $3,941/mo)
      await planner.locator('[aria-label="Buyer profile"] button:has-text("Investor")').click();
      await planner.locator('input[aria-label="Property purchase price"]').fill('800000');
      await planner.locator('[aria-label="Deposit percentage presets"] button:has-text("20%")').click();

      const metricBoxes = planner.locator('.property-metric-box');
      await expect(metricBoxes.nth(0)).toContainText('$30,187');
      await expect(metricBoxes.nth(3)).toContainText('$3,941/mo');
      await expect(planner).toContainText('adds investment loan on top of existing housing');

      const applyBtn = planner.locator('.property-apply-btn');
      await expect(applyBtn).toBeEnabled();
      await applyBtn.click();

      const activePill = whatIfSection.locator('.saved-scenario-pill.active .saved-scenario-select');
      await expect(activePill).toHaveText('NSW $800,000 (20% dep)');

      // Investor mode keeps existing $3,800/mo rent and adds full $3,941/mo mortgage
      const investorLeftover = parseCurrency(
        await whatIfSection.locator('div:text-is("Left over each month") + div').innerText()
      );
      expect(baselineLeftover - investorLeftover).toBe(3941);
      await expect(whatIfSection).toContainText('−$3,941 vs your normal month');

      // Re-open Property Planner tab and test $0 purchase price disables Apply button cleanly without NaN/Infinity
      await whatIfSection
        .locator('[role="tablist"][aria-label="What-If scenario tools"] button[role="tab"]:has-text("Property Planner")')
        .click();
      const priceInput = planner.locator('input[aria-label="Property purchase price"]');
      await priceInput.fill('0');
      await expect(metricBoxes.nth(0)).toContainText('$0');
      await expect(planner.locator('.property-concession-meta')).toContainText('Enter property price');
      await expect(applyBtn).toBeDisabled();

      // Test <5% deposit warning banner on mobile without overflow
      await priceInput.fill('800000');
      await planner.locator('input[aria-label="Deposit percentage"]').fill('3');
      await expect(planner).toContainText('above standard 95% lending caps');

      const finalOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(finalOverflow, `${vp.label} final overflow on What-if`).toBe(false);

      const bodyText = await page.innerText('body');
      expect(bodyText).not.toContain('NaN');
      expect(bodyText).not.toContain('Infinity');
      expect(bodyText).not.toContain('undefined');

      expect(pageErrors).toEqual([]);
      expect(consoleErrors).toEqual([]);
    }
  });
});
