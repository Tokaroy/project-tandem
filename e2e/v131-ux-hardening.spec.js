import { test, expect } from '@playwright/test';

test.describe('Project Tandem v1.3.1 UX Hardening Suite', () => {
  test('V131-01: Mobile 4-tab navigation reaches Income and Tools menu opens all utility modals', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    // All 4 mobile bottom nav tabs should be visible
    const nav = page.locator('.mobile-bottom-nav');
    await expect(nav).toBeVisible();
    for (const label of ['Month', 'Income', 'Spending', 'What-if']) {
      await expect(nav.locator(`.mobile-nav-item:has-text("${label}")`)).toBeVisible();
    }

    // Navigate to Income tab via mobile pill bar
    await nav.locator('.mobile-nav-item:has-text("Income")').click();
    await expect(page.locator('input[type="number"]').first()).toBeVisible();

    // Return to Month tab and open mobile Tools & settings menu
    await nav.locator('.mobile-nav-item:has-text("Month")').click();
    const toolsBtn = page.locator('button.mobile-tools-btn');
    await expect(toolsBtn).toBeVisible();

    // Open & close ATO Rates & Math
    await toolsBtn.click();
    await page.locator('.mobile-tools-item:has-text("ATO Rates & Math")').click();
    await expect(page.locator('.modal-title:has-text("ATO Tax Rates & Financial Assumptions")')).toBeVisible();
    await page.locator('.modal-footer button:has-text("Got it, Back to App")').click();
    await expect(page.locator('.modal-title:has-text("ATO Tax Rates & Financial Assumptions")')).toHaveCount(0);

    // Open & close Feedback & Ideas
    await toolsBtn.click();
    await page.locator('.mobile-tools-item:has-text("Feedback & Ideas")').click();
    await expect(page.locator('.modal-title:has-text("Shape Project Tandem")')).toBeVisible();
    await page.locator('.feedback-modal button[aria-label="Close modal"]').click();
    await expect(page.locator('.modal-title:has-text("Shape Project Tandem")')).toHaveCount(0);

    // Open & close Backup & Export
    await toolsBtn.click();
    await page.locator('.mobile-tools-item:has-text("Backup & Export")').click();
    await expect(page.locator('.modal-title:has-text("Backup, Export & Restore")')).toBeVisible();
    await page.locator('.export-modal-content button[aria-label="Close modal"]').click();
    await expect(page.locator('.modal-title:has-text("Backup, Export & Restore")')).toHaveCount(0);
  });

  test('V131-02: Desktop utility modals and Paywall dismissal semantics (active vs expired)', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // DesktopSidebar reflects v1.3.1 and exposes ATO + Feedback triggers
    await expect(page.locator('.sidebar-meta-btn:has-text("v1.3.1 · Export & backup")')).toBeVisible();
    await page.locator('.sidebar-meta-btn:has-text("ATO Rates & Math")').click();
    await expect(page.locator('.modal-title:has-text("ATO Tax Rates & Financial Assumptions")')).toBeVisible();
    await page.locator('.modal-footer button:has-text("Got it, Back to App")').click();

    await page.locator('.sidebar-meta-btn:has-text("Feedback & Ideas")').click();
    await expect(page.locator('.modal-title:has-text("Shape Project Tandem")')).toBeVisible();
    await page.locator('.feedback-modal button[aria-label="Close modal"]').click();

    // Active trial: clicking trial label opens PaywallModal with remaining-days copy and allows X, backdrop, and Escape dismissal
    await page.locator('.sidebar-trial-label').click();
    await expect(page.locator('.paywall-modal')).toBeVisible();
    await expect(page.locator('.paywall-subtitle')).toContainText('days left');

    // Dismiss via X button
    await page.locator('.paywall-close-btn').click();
    await expect(page.locator('.paywall-modal')).toHaveCount(0);

    // Re-open and dismiss via Escape key
    await page.locator('.sidebar-trial-label').click();
    await expect(page.locator('.paywall-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.paywall-modal')).toHaveCount(0);

    // Re-open and dismiss via backdrop click
    await page.locator('.sidebar-trial-label').click();
    await expect(page.locator('.paywall-modal')).toBeVisible();
    await page.locator('.paywall-backdrop').click({ position: { x: 10, y: 10 } });
    await expect(page.locator('.paywall-modal')).toHaveCount(0);

    // Expired trial: hard gate omits X close button
    await page.evaluate(() => {
      localStorage.setItem('tandem_trial_simulated_expired', 'true');
    });
    await page.reload();
    await expect(page.locator('.paywall-modal')).toBeVisible();
    await expect(page.locator('.paywall-subtitle')).toContainText('has concluded');
    await expect(page.locator('.paywall-close-btn')).toHaveCount(0);
  });

  test('V131-03: What-if Save scenario creates, switches, and deletes saved scenario pills', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    await expect(page.locator('.saved-scenarios-strip')).toBeVisible();

    // Apply Single income preset then save as a new named scenario
    await page.locator('.cat-filter-btn:has-text("Single income")').click();
    await page.locator('button:has-text("Save scenario")').click();

    const nameInput = page.locator('input[aria-label="Scenario name"]');
    await expect(nameInput).toBeVisible();
    await nameInput.fill('Custom Rate Stress');
    await page.locator('.scenario-save-form button:has-text("Confirm")').click();

    await expect(page.locator('button:has-text("Saved ✓")')).toBeVisible();
    const newPill = page.locator('.saved-scenario-pill:has-text("Custom Rate Stress")');
    await expect(newPill).toBeVisible();
    await expect(newPill).toHaveClass(/active/);

    // Switch to another saved scenario pill and back
    const otherPill = page.locator('.saved-scenario-pill:has-text("Mortgage Spike")');
    await otherPill.locator('.saved-scenario-select').click();
    await expect(otherPill).toHaveClass(/active/);

    await newPill.locator('.saved-scenario-select').click();
    await expect(newPill).toHaveClass(/active/);

    // Delete the newly created scenario pill
    await page.locator('button[aria-label="Delete Custom Rate Stress"]').click();
    await expect(page.locator('.saved-scenario-pill:has-text("Custom Rate Stress")')).toHaveCount(0);
  });
});
