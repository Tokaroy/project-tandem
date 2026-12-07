import { test, expect } from '@playwright/test';

test.describe('Project Tandem v1.8.1 — Engagement & Progress Celebrations E2E Suite', () => {
  test('V181-01: Desktop (1280x800) Couple Momentum card, target badge, Next-Win CTA, Month Closed sparkle & streak, and Scenario toast with zero external requests', async ({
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

    // 1. Savings Goal Funded badge & ring completion state
    const targetBadge = page.locator('.hero-target-badge');
    await expect(targetBadge).toBeVisible();
    await expect(targetBadge).toContainText('Savings goal funded');
    await expect(page.locator('.ring-pct-label')).toHaveText('target hit');

    // 2. Expand Calm Home progressive-disclosure drawer to inspect Couple Momentum card
    const disclosureToggle = page.locator('button.calm-disclosure-toggle');
    await expect(disclosureToggle).toBeVisible();
    await disclosureToggle.click();

    const momentumCard = page.locator('.momentum-card[aria-label="Couple progress milestones"]');
    await expect(momentumCard).toBeVisible();
    await expect(momentumCard.locator('.momentum-level-title')).toHaveText('Building Momentum');
    await expect(momentumCard.locator('.momentum-count-pill')).toHaveText('3 / 5 wins');

    const progressBar = momentumCard.locator('[role="progressbar"]');
    await expect(progressBar).toBeVisible();
    await expect(progressBar).toHaveAttribute('aria-valuenow', '60');
    await expect(progressBar).toHaveAttribute('aria-valuemin', '0');
    await expect(progressBar).toHaveAttribute('aria-valuemax', '100');

    const pills = momentumCard.locator('[role="listitem"]');
    await expect(pills).toHaveCount(5);

    // 3. Clicking Next-Win CTA ("Personalise in 60s") opens 60-second setup and unlocks "Household Setup"
    const nextWinBtn = momentumCard.locator('.momentum-next-btn');
    await expect(nextWinBtn).toContainText('Personalise in 60s');
    await nextWinBtn.click();

    const onboardingDialog = page.locator('[role="dialog"][aria-labelledby="onboarding-reveal-title"]');
    await expect(onboardingDialog).toBeVisible();
    await onboardingDialog.locator('button.onboarding-primary-btn:has-text("Continue")').click();
    await onboardingDialog.locator('button.onboarding-primary-btn:has-text("Continue")').click();
    await onboardingDialog
      .locator('button.onboarding-primary-btn:has-text("Reveal my freedom number")')
      .click();
    await onboardingDialog.locator('button.onboarding-primary-btn:has-text("Enter Calm Home")').click();
    await expect(onboardingDialog).toHaveCount(0);

    const toastStatus = page.locator('.celebration-toast-wrap[role="status"]');
    await expect(toastStatus).toBeVisible();
    await toastStatus.locator('.celebration-toast-close').click();
    await expect(toastStatus).toHaveCount(0);

    // Verify "Household Setup" is unlocked (4 / 5 wins, Strong Stride)
    await expect(momentumCard.locator('.momentum-level-title')).toHaveText('Strong Stride');
    await expect(momentumCard.locator('.momentum-count-pill')).toHaveText('4 / 5 wins');
    const setupPill = momentumCard.locator('[role="listitem"]', { hasText: 'Household Setup' });
    await expect(setupPill).toHaveClass(/momentum-pill-unlocked/);
    await expect(setupPill).toHaveAttribute('aria-label', 'Household Setup: Unlocked');

    // Navigate to Income -> Super Estimator, apply an estimate, and verify neutral toast copy
    await page.locator('.sidebar-nav-item:has-text("Income")').click();
    await page
      .locator('[role="tablist"][aria-label="Income views"] button[role="tab"]:has-text("Super Estimator")')
      .click();
    const superPresetRow = page.locator('.super-preset-row[aria-label="Monthly sacrifice presets"]');
    await expect(superPresetRow).toBeVisible();
    await superPresetRow.locator('.super-preset-chip').nth(1).click();
    await page.locator('.super-apply-btn').click();
    await expect(toastStatus).toBeVisible();
    await expect(toastStatus).toContainText('Super estimate updated');
    await toastStatus.locator('.celebration-toast-close').click();
    await expect(toastStatus).toHaveCount(0);

    // 4. Return to Month tab, expand intelligence drawer, and close out the month -> sparkle burst, streak stat, celebration toast
    await page.locator('.sidebar-nav-item:has-text("Overview")').click();
    await disclosureToggle.click();
    await expect(momentumCard.locator('.momentum-level-title')).toHaveText('Strong Stride');
    await expect(momentumCard.locator('.momentum-count-pill')).toHaveText('4 / 5 wins');

    await page.locator('.btn-close-month').click();

    const monthClosedDialog = page.locator('[role="dialog"][aria-labelledby="month-closed-title"]');
    await expect(monthClosedDialog).toBeVisible();
    await expect(monthClosedDialog.locator('.celebrate-burst')).toBeVisible();
    await expect(monthClosedDialog.locator('.celebrate-burst .burst-spark')).toHaveCount(8);

    const stats = monthClosedDialog.locator('.celebrate-stats-row .celebrate-stat');
    await expect(stats).toHaveCount(3);
    await expect(stats.nth(2)).toContainText('1');
    await expect(stats.nth(2)).toContainText('mo streak');

    // Quantified celebration toast fires on target-hit close-out
    await expect(toastStatus).toBeVisible();
    await expect(toastStatus).toContainText('Month closed on target');

    // Dismiss modal and verify 5 / 5 Financial Clarity state
    await monthClosedDialog.locator('.btn-start-next').click();
    await expect(monthClosedDialog).toHaveCount(0);

    await expect(momentumCard.locator('.momentum-level-title')).toHaveText('Financial Clarity');
    await expect(momentumCard.locator('.momentum-count-pill')).toHaveText('5 / 5 wins');
    await expect(momentumCard.locator('.momentum-streak-pill')).toContainText('1-mo streak');
    await expect(progressBar).toHaveAttribute('aria-valuenow', '100');
    await expect(momentumCard.locator('.momentum-complete-banner')).toContainText(
      'All 5 household clarity milestones unlocked together.'
    );

    // 5. Save a What-If scenario -> verifies "Scenario locked in" toast & "Future-Proofed" unlocked
    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    await page
      .locator('[role="tablist"][aria-label="What-If scenario tools"] button[role="tab"]:has-text("Property Planner")')
      .click();
    const applyPropertyBtn = page.locator('.property-planner-card .property-apply-btn');
    await expect(applyPropertyBtn).toBeVisible();
    await applyPropertyBtn.click();

    await expect(toastStatus).toBeVisible();
    await expect(toastStatus).toContainText('Scenario locked in');

    await page.locator('.sidebar-nav-item:has-text("Overview")').click();
    await disclosureToggle.click();
    const futureProofedPill = momentumCard.locator('[role="listitem"]', {
      hasText: 'Future-Proofed'
    });
    await expect(futureProofedPill).toHaveClass(/momentum-pill-unlocked/);
    await expect(futureProofedPill).toHaveAttribute('aria-label', 'Future-Proofed: Unlocked');

    // 6. Verify zero external fetch/XHR network requests and zero runtime errors
    const externalFetchOrXhr = recordedRequests.filter(
      (req) =>
        (req.resourceType === 'fetch' || req.resourceType === 'xhr') &&
        new URL(req.url).origin !== localOrigin
    );
    expect(externalFetchOrXhr).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('V181-02: Mobile (390x844) renders Couple Momentum card, Month Closed 3-stat modal, and CelebrationToast cleanly with zero horizontal overflow', async ({
    page
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') consoleErrors.push(msg.text());
    });

    const viewport = { width: 390, height: 844 };
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.evaluate(() => localStorage.clear());
    await page.reload();

    // Expand Calm Home progressive-disclosure drawer on mobile and verify Couple Momentum card with zero overflow
    await page.locator('button.calm-disclosure-toggle').click();
    const momentumCard = page.locator('.momentum-card[aria-label="Couple progress milestones"]');
    await expect(momentumCard).toBeVisible();
    await momentumCard.scrollIntoViewIfNeeded();

    const momentumBox = await momentumCard.boundingBox();
    expect(momentumBox).not.toBeNull();
    expect(momentumBox.x).toBeGreaterThanOrEqual(0);
    expect(momentumBox.x + momentumBox.width).toBeLessThanOrEqual(viewport.width);

    const overviewOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overviewOverflow).toBe(false);

    // Close out the month on mobile (Layer 2 button is always accessible) -> verify 3-stat modal + CelebrationToast fit cleanly
    await page.locator('.btn-close-month').click();

    const monthClosedDialog = page.locator('[role="dialog"][aria-labelledby="month-closed-title"]');
    await expect(monthClosedDialog).toBeVisible();
    await expect(monthClosedDialog.locator('.celebrate-stats-row .celebrate-stat')).toHaveCount(3);
    await expect(monthClosedDialog.locator('.celebrate-burst')).toBeVisible();

    const modalCardBox = await monthClosedDialog.locator('.month-closed-card').boundingBox();
    expect(modalCardBox).not.toBeNull();
    expect(modalCardBox.x).toBeGreaterThanOrEqual(0);
    expect(modalCardBox.x + modalCardBox.width).toBeLessThanOrEqual(viewport.width);

    const toast = page.locator('.celebration-toast-wrap[role="status"] .celebration-toast');
    await expect(toast).toBeVisible();
    await expect(toast).toContainText('Month closed on target');

    const toastBox = await toast.boundingBox();
    expect(toastBox).not.toBeNull();
    expect(toastBox.x).toBeGreaterThanOrEqual(0);
    expect(toastBox.x + toastBox.width).toBeLessThanOrEqual(viewport.width);

    const modalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(modalOverflow).toBe(false);

    // Escape closes modal cleanly
    await page.keyboard.press('Escape');
    await expect(monthClosedDialog).toHaveCount(0);

    const bodyText = await page.innerText('body');
    expect(bodyText).not.toContain('NaN');
    expect(bodyText).not.toContain('Infinity');
    expect(bodyText).not.toContain('undefined');
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });
});
