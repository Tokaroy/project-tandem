import { test, expect } from '@playwright/test';

test.describe('Project Tandem v1.10.0 — Calm Home & 60-Second Onboarding E2E Suite', () => {
  test('V1100-01: Desktop (1280x800) 3-step 60-second Onboarding Reveal flow persists names/avatars/target across reload, fires CelebrationToast, and reopens from Desktop Sidebar', async ({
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

    // 1. Fresh state displays non-blocking 60-Second Setup banner
    const welcomeBanner = page.locator('.onboarding-welcome-banner[aria-label="60-second personal setup"]');
    await expect(welcomeBanner).toBeVisible();
    await welcomeBanner.locator('button.onboarding-welcome-cta:has-text("Personalise in 60s")').click();

    const dialog = page.locator('[role="dialog"][aria-labelledby="onboarding-reveal-title"]');
    await expect(dialog).toBeVisible();

    // 2. Step 1: Partner Names -> live initials preview
    await expect(dialog.locator('#onboarding-reveal-title')).toContainText("Who's planning together?");
    await dialog.locator('input[aria-label="Partner 1 name"]').fill('Maya Chen');
    await dialog.locator('input[aria-label="Partner 2 name"]').fill('Liam');
    await expect(dialog.locator('.onboarding-avatar-p1')).toHaveText('MC');
    await expect(dialog.locator('.onboarding-avatar-p2')).toHaveText('LI');
    await dialog.locator('button.onboarding-primary-btn:has-text("Continue")').click();

    // 3. Step 2: Gross Annual Salaries -> live combined take-home strip
    await expect(dialog.locator('#onboarding-reveal-title')).toContainText(
      'What are your gross annual salaries?'
    );
    await dialog.locator('input[aria-label="Partner 1 gross annual salary"]').fill('145000');
    await dialog.locator('input[aria-label="Partner 2 gross annual salary"]').fill('105000');
    await expect(dialog.locator('.onboarding-live-strip')).toContainText('Estimated combined take-home');
    await expect(dialog.locator('.onboarding-live-strip strong')).toContainText('$');
    await dialog.locator('button.onboarding-primary-btn:has-text("Continue")').click();

    // 4. Step 3: Monthly Savings Goal -> preset chip & funding coverage strip
    await expect(dialog.locator('#onboarding-reveal-title')).toContainText(
      'Set your monthly savings goal'
    );
    const chip2500 = dialog.locator('.hero-goal-chips button:has-text("$2.5k")');
    await chip2500.click();
    await expect(chip2500).toHaveAttribute('aria-pressed', 'true');
    await expect(dialog.locator('input[aria-label="Onboarding monthly savings goal"]')).toHaveValue(
      '2500'
    );
    await expect(dialog.locator('.onboarding-live-strip')).toContainText('% funded');
    await dialog.locator('button.onboarding-primary-btn:has-text("Reveal my freedom number")').click();

    // 5. Step 4: Freedom-Number Reveal -> Enter Calm Home
    await expect(dialog.locator('.onboarding-reveal-badge')).toContainText(
      'Maya Chen & Liam · Monthly Freedom Number'
    );
    await expect(dialog.locator('.onboarding-reveal-number')).toContainText('$');
    await expect(dialog.locator('.onboarding-reveal-summary')).not.toBeEmpty();
    await expect(dialog.locator('.onboarding-reveal-stats .onboarding-reveal-stat')).toHaveCount(3);
    await dialog.locator('button.onboarding-primary-btn:has-text("Enter Calm Home")').click();

    // 6. Modal closes, welcome banner disappears, CelebrationToast fires, and personalised values apply
    await expect(dialog).toHaveCount(0);
    await expect(welcomeBanner).toHaveCount(0);

    const toast = page.locator('.celebration-toast-wrap[role="status"]');
    await expect(toast).toBeVisible();
    await expect(toast).toContainText('Household personalised');

    await expect(page.locator('.sidebar-brand-sub')).toHaveText('Maya Chen & Liam');
    await expect(page.locator('.avatar-circle.avatar-primary')).toHaveText('MC');
    await expect(page.locator('.avatar-circle.avatar-secondary')).toHaveText('LI');
    await expect(page.locator('input[aria-label="Monthly savings target"]')).toHaveValue('2500');

    // 7. Reload persists personalised names, avatars, target, and completed flag
    await page.reload();
    await expect(welcomeBanner).toHaveCount(0);
    await expect(page.locator('.sidebar-brand-sub')).toHaveText('Maya Chen & Liam');
    await expect(page.locator('.avatar-circle.avatar-primary')).toHaveText('MC');
    await expect(page.locator('.avatar-circle.avatar-secondary')).toHaveText('LI');
    await expect(page.locator('input[aria-label="Monthly savings target"]')).toHaveValue('2500');

    const stored = await page.evaluate(() => {
      const raw = localStorage.getItem('project_tandem_app_v1');
      return raw ? JSON.parse(raw) : null;
    });
    expect(stored.onboardingCompleted).toBe(true);
    expect(stored.partners[0].name).toBe('Maya Chen');
    expect(stored.partners[1].name).toBe('Liam');
    expect(stored.savingsTargetMonthly).toBe(2500);

    // 8. Reopen 60s Setup from Desktop Sidebar and dismiss with Escape
    await page.locator('.desktop-sidebar button.sidebar-meta-btn:has-text("60s Setup")').click();
    await expect(dialog).toBeVisible();
    await expect(dialog.locator('input[aria-label="Partner 1 name"]')).toHaveValue('Maya Chen');
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);

    // 9. Zero external fetch/XHR requests, zero runtime errors, zero NaN/Infinity/undefined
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

  test('V1100-02: "Skip & explore demo" persists onboardingCompleted across reload, and legacy saved state without flag never shows the banner', async ({
    page
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    const welcomeBanner = page.locator('.onboarding-welcome-banner[aria-label="60-second personal setup"]');
    await expect(welcomeBanner).toBeVisible();

    // Click Skip & explore demo
    await welcomeBanner.locator('button.onboarding-welcome-skip:has-text("Skip & explore demo")').click();
    await expect(welcomeBanner).toHaveCount(0);

    const storedAfterSkip = await page.evaluate(() => {
      const raw = localStorage.getItem('project_tandem_app_v1');
      return raw ? JSON.parse(raw) : null;
    });
    expect(storedAfterSkip.onboardingCompleted).toBe(true);

    // Reload -> banner stays dismissed
    await page.reload();
    await expect(welcomeBanner).toHaveCount(0);

    // Seed a legacy v2 state missing the onboardingCompleted key -> returning users must NOT see the banner
    await page.evaluate(() => {
      const legacyState = {
        schemaVersion: 2,
        partners: [
          {
            id: 'p1',
            name: 'Jordan',
            initials: 'JO',
            salary: 130000,
            salaryFrequency: 'annual',
            superMode: 'rate',
            superRate: 12,
            superFixedAmount: 0,
            superFixedFrequency: 'annual',
            hasHecsHelpDebt: false,
            salarySacrificeAmount: 0,
            salarySacrificeFrequency: 'monthly',
            taxDeductionsAnnual: 0,
            extraIncomes: []
          },
          {
            id: 'p2',
            name: 'Taylor',
            initials: 'TA',
            salary: 95000,
            salaryFrequency: 'annual',
            superMode: 'rate',
            superRate: 12,
            superFixedAmount: 0,
            superFixedFrequency: 'annual',
            hasHecsHelpDebt: false,
            salarySacrificeAmount: 0,
            salarySacrificeFrequency: 'monthly',
            taxDeductionsAnnual: 0,
            extraIncomes: []
          }
        ],
        expenses: [
          {
            id: 'x1',
            label: 'Rent',
            amount: 2600,
            frequency: 'monthly',
            assignedTo: 'shared',
            category: 'Housing'
          }
        ],
        savingsTargetMonthly: 1800,
        scenarioMode: false,
        activeScenarioId: 'scen-1',
        scenarios: [],
        closedMonths: []
      };
      localStorage.setItem('project_tandem_app_v1', JSON.stringify(legacyState));
    });

    await page.reload();
    await expect(page.locator('.sidebar-brand-sub')).toHaveText('Jordan & Taylor');
    await expect(welcomeBanner).toHaveCount(0);

    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('V1100-03: Calm Home 3-layer structure on Desktop (1280x800) and Mobile (390x844) with collapsed-by-default progressive-disclosure drawer, zero overflow, and zero external requests', async ({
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

    const viewports = [
      { label: 'Desktop', width: 1280, height: 800, isMobile: false },
      { label: 'Mobile', width: 390, height: 844, isMobile: true }
    ];

    for (const vp of viewports) {
      await page.setViewportSize({ width: vp.width, height: vp.height });
      await page.goto('/');
      await page.evaluate(() => localStorage.clear());
      await page.reload();

      // Layer 1: Hero Freedom Card + plain-language calm summary
      await expect(page.locator('.calm-layer-hero')).toBeVisible();
      const calmSummary = page.locator('.hero-calm-summary');
      await expect(calmSummary).toBeVisible();
      await expect(calmSummary).toContainText('All outgoings covered');

      // Layer 2: Quick Play strip + 2x2 KPI Bento Tiles + Close Month
      await expect(page.locator('.calm-layer-actions .quick-play-strip')).toBeVisible();
      await expect(page.locator('.calm-layer-actions .kpi-bento-grid > .flow-row')).toHaveCount(4);
      await expect(page.locator('.calm-layer-actions button.btn-close-month')).toBeVisible();

      // Layer 3: Progressive-disclosure drawer collapsed by default
      const toggleBtn = page.locator('button.calm-disclosure-toggle');
      const drawer = page.locator('#calm-intelligence-drawer');
      await expect(toggleBtn).toBeVisible();
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      await expect(toggleBtn).toHaveAttribute('aria-controls', 'calm-intelligence-drawer');
      await expect(drawer).toHaveCount(0);

      // Zero horizontal overflow in collapsed state
      const collapsedOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(collapsedOverflow, `${vp.label} collapsed overflow`).toBe(false);

      // Expand drawer -> reveals Momentum, Contextual Insight, and Financial Copilot
      await toggleBtn.click();
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'true');
      await expect(drawer).toBeVisible();
      await expect(drawer.locator('.momentum-card')).toBeVisible();
      await expect(drawer.locator('.context-intel-card')).toBeVisible();
      await expect(drawer.locator('.copilot-tabs-bar')).toBeVisible();

      // Zero horizontal overflow in expanded state
      const expandedOverflow = await page.evaluate(
        () => document.documentElement.scrollWidth > document.documentElement.clientWidth
      );
      expect(expandedOverflow, `${vp.label} expanded overflow`).toBe(false);

      // Collapse drawer again
      await toggleBtn.click();
      await expect(toggleBtn).toHaveAttribute('aria-expanded', 'false');
      await expect(drawer).toHaveCount(0);

      // On mobile, verify 60-Second Setup is accessible from the tools menu and fits viewport cleanly
      if (vp.isMobile) {
        await page.locator('button.mobile-tools-btn[aria-label="Tools & settings"]').click();
        await page.locator('[role="menuitem"]:has-text("60-Second Setup")').click();
        const modal = page.locator('[role="dialog"][aria-labelledby="onboarding-reveal-title"]');
        await expect(modal).toBeVisible();
        const modalBox = await modal.locator('.onboarding-card').boundingBox();
        expect(modalBox).not.toBeNull();
        expect(modalBox.x).toBeGreaterThanOrEqual(0);
        expect(modalBox.x + modalBox.width).toBeLessThanOrEqual(vp.width);
        await modal.locator('button.onboarding-close-btn').click();
        await expect(modal).toHaveCount(0);
      }

      const bodyText = await page.innerText('body');
      expect(bodyText).not.toContain('NaN');
      expect(bodyText).not.toContain('Infinity');
      expect(bodyText).not.toContain('undefined');
    }

    const localOrigin = new URL(page.url()).origin;
    const externalFetchOrXhr = recordedRequests.filter(
      (req) =>
        (req.resourceType === 'fetch' || req.resourceType === 'xhr') &&
        new URL(req.url).origin !== localOrigin
    );
    expect(externalFetchOrXhr).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
