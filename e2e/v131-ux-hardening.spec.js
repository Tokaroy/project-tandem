import { test, expect } from '@playwright/test';
import { APP_VERSION } from '../src/config/version.ts';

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

    // Open & close Free & Local-First (AboutModal)
    await toolsBtn.click();
    await page.locator('.mobile-tools-item:has-text("Free & Local-First")').click();
    await expect(page.locator('.about-modal')).toBeVisible();
    await expect(page.locator('#about-modal-title')).toHaveText('Project Tandem');
    await page.locator('.about-close-btn').click();
    await expect(page.locator('.about-modal')).toHaveCount(0);
  });

  test('V131-02: Desktop utility modals, AboutModal dismissal & Feedback handoff, and legacy expired-trial immunity', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // DesktopSidebar reflects canonical APP_VERSION and exposes ATO + Feedback triggers
    await expect(page.locator(`.sidebar-meta-btn:has-text("v${APP_VERSION} · Export & backup")`)).toBeVisible();
    await page.locator('.sidebar-meta-btn:has-text("ATO Rates & Math")').click();
    await expect(page.locator('.modal-title:has-text("ATO Tax Rates & Financial Assumptions")')).toBeVisible();
    await page.locator('.modal-footer button:has-text("Got it, Back to App")').click();

    await page.locator('.sidebar-meta-btn:has-text("Feedback & Ideas")').click();
    await expect(page.locator('.modal-title:has-text("Shape Project Tandem")')).toBeVisible();
    await page.locator('.feedback-modal button[aria-label="Close modal"]').click();

    // Clicking status label opens AboutModal and allows X, Escape, and backdrop dismissal
    await page.locator('.sidebar-status-label').click();
    await expect(page.locator('.about-modal')).toBeVisible();
    await expect(page.locator('.about-tag')).toHaveText('100% FREE · LOCAL-FIRST');

    // Dismiss via X button
    await page.locator('.about-close-btn').click();
    await expect(page.locator('.about-modal')).toHaveCount(0);

    // Re-open and dismiss via Escape key
    await page.locator('.sidebar-status-label').click();
    await expect(page.locator('.about-modal')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('.about-modal')).toHaveCount(0);

    // Re-open and dismiss via backdrop click
    await page.locator('.sidebar-status-label').click();
    await expect(page.locator('.about-modal')).toBeVisible();
    await page.locator('.about-backdrop').click({ position: { x: 10, y: 10 } });
    await expect(page.locator('.about-modal')).toHaveCount(0);

    // Re-open and hand off via "Vote on Next Features" into FeedbackModal
    await page.locator('.sidebar-status-label').click();
    await expect(page.locator('.about-modal')).toBeVisible();
    await page.locator('.about-modal button:has-text("Vote on Next Features")').click();
    await expect(page.locator('.about-modal')).toHaveCount(0);
    await expect(page.locator('.feedback-modal')).toBeVisible();
    await page.locator('.feedback-modal button[aria-label="Close modal"]').click();
    await expect(page.locator('.feedback-modal')).toHaveCount(0);

    // Legacy simulated-expired trial key must neither lock out the app nor hide dismissal controls
    await page.evaluate(() => {
      localStorage.setItem('tandem_trial_simulated_expired', 'true');
    });
    await page.reload();
    await expect(page.locator('[role="dialog"]')).toHaveCount(0);
    await expect(page.locator('.sidebar-status-label')).toHaveText('Free · 100% Local-First');
    await page.locator('.sidebar-status-label').click();
    await expect(page.locator('.about-modal')).toBeVisible();
    await expect(page.locator('.about-close-btn')).toBeVisible();
    await page.locator('.about-close-btn').click();
    await expect(page.locator('.about-modal')).toHaveCount(0);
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

  test('V131-04: Zero income and zero scenario cashflow render $0 cleanly without stale fallbacks', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // Zero out both partner salaries and remove Partner 1's extra income line
    await page.locator('.sidebar-nav-item:has-text("Income")').click();
    const partnerCards = page.locator('.partner-card');
    await partnerCards.nth(0).locator('input[type="number"]').first().fill('0');
    const removeExtraBtn = partnerCards.nth(0).locator('button[title="Remove extra income line"]');
    while ((await removeExtraBtn.count()) > 0) {
      await removeExtraBtn.first().click();
    }
    await partnerCards.nth(1).locator('input[type="number"]').first().fill('0');

    // Verify Coming in is $0 on Overview (no fallback numbers)
    await page.locator('.sidebar-nav-item:has-text("Overview")').click();
    await expect(page.locator('.flow-row', { hasText: 'Coming in' }).locator('.flow-row-amount')).toHaveText('$0');

    // Verify What-If displays $0 Coming in and negative cashflow (not stale $6,216 / $13,083 fallbacks)
    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    const whatIfSection = page.locator('section[aria-label="What-If Scenario Stress Test"]');
    await whatIfSection.locator('.cat-filter-btn:has-text("Single income")').click();
    await expect(whatIfSection.locator('.flow-row', { hasText: 'Coming in' }).locator('span').nth(1)).toHaveText('$0');
    const leftoverDisplay = whatIfSection.locator('div:text-is("Left over each month") + div');
    await expect(leftoverDisplay).not.toHaveText('$6,216');
    await expect(leftoverDisplay).toContainText('-$');

    // Now remove all baseline expenses so scenario expenses and net cashflow become exact $0
    await page.locator('.sidebar-nav-item:has-text("Expenses")').click();
    const deleteExpenseBtns = page.locator('.expense-card-item button[title="Delete item"]');
    while ((await deleteExpenseBtns.count()) > 0) {
      await deleteExpenseBtns.first().click();
    }

    // Overview must show exact $0 across hero buffer, Coming in, and Going out
    await page.locator('.sidebar-nav-item:has-text("Overview")').click();
    await expect(page.locator('.hero-hero-number')).toHaveText('$0');
    await expect(page.locator('.flow-row', { hasText: 'Coming in' }).locator('.flow-row-amount')).toHaveText('$0');
    await expect(page.locator('.flow-row', { hasText: 'Going out' }).locator('.flow-row-sub')).toHaveText('0 regular outgoings');
    await expect(page.locator('.flow-row', { hasText: 'Going out' }).locator('.flow-row-amount')).toHaveText('$0');

    // What-If must show exact $0 leftover, Coming in, and Going out (never stale 6216 / 13083 / 6867)
    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    await expect(leftoverDisplay).toHaveText('$0');
    await expect(whatIfSection.locator('.flow-row', { hasText: 'Coming in' }).locator('span').nth(1)).toHaveText('$0');
    await expect(whatIfSection.locator('.flow-row', { hasText: 'Going out' }).locator('span').nth(1)).toHaveText('$0');

    const bodyText = await page.innerText('body');
    expect(bodyText).not.toContain('NaN');
    expect(bodyText).not.toContain('Infinity');
    expect(bodyText).not.toContain('undefined');
  });

  test('V131-05: Deleting an inactive saved scenario pill preserves the currently active scenario', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    const whatIfSection = page.locator('section[aria-label="What-If Scenario Stress Test"]');

    // Create and activate a custom scenario
    await whatIfSection.locator('.cat-filter-btn:has-text("Single income")').click();
    await whatIfSection.locator('button:has-text("Save scenario")').click();
    await page.locator('input[aria-label="Scenario name"]').fill('Active Keep Test');
    await page.locator('.scenario-save-form button:has-text("Confirm")').click();

    const activePill = page.locator('.saved-scenario-pill:has-text("Active Keep Test")');
    const inactivePill = page.locator('.saved-scenario-pill:has-text("Mortgage Spike")');
    await expect(activePill).toHaveClass(/active/);
    await expect(activePill.locator('.saved-scenario-select')).toHaveAttribute('aria-pressed', 'true');
    await expect(inactivePill).not.toHaveClass(/active/);
    await expect(inactivePill.locator('.saved-scenario-select')).toHaveAttribute('aria-pressed', 'false');

    const leftoverBefore = await whatIfSection.locator('div:text-is("Left over each month") + div').innerText();

    // Delete the inactive pill
    await page.locator('button[aria-label="Delete Mortgage Spike (+ $600/mo)"]').click();
    await expect(page.locator('.saved-scenario-pill:has-text("Mortgage Spike")')).toHaveCount(0);

    // Active scenario remains selected and preserves its calculated figures
    await expect(activePill).toHaveClass(/active/);
    await expect(activePill.locator('.saved-scenario-select')).toHaveAttribute('aria-pressed', 'true');
    await expect(whatIfSection.locator('div:text-is("Left over each month") + div')).toHaveText(leftoverBefore);

    // Deleting the remaining inactive pill leaves 1 scenario and hides delete button
    await page.locator('button[aria-label="Delete Single Income (Alex only)"]').click();
    await expect(page.locator('.saved-scenario-pill')).toHaveCount(1);
    await expect(activePill).toHaveClass(/active/);
    await expect(page.locator('.saved-scenario-delete')).toHaveCount(0);
  });

  test('V131-06: Empty/whitespace scenario name blocks save and Escape cancels inline save form', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    const initialCount = await page.locator('.saved-scenario-pill').count();

    await page.locator('button:has-text("Save scenario")').click();
    const nameInput = page.locator('input[aria-label="Scenario name"]');
    const confirmBtn = page.locator('.scenario-save-form button[type="submit"]');

    await expect(nameInput).toBeVisible();
    await expect(nameInput).toBeFocused();

    // Empty name disables Confirm
    await nameInput.fill('');
    await expect(confirmBtn).toBeDisabled();

    // Whitespace-only name keeps Confirm disabled and Enter does not save
    await nameInput.fill('   ');
    await expect(confirmBtn).toBeDisabled();
    await nameInput.press('Enter');
    await expect(page.locator('.scenario-save-form')).toBeVisible();
    await expect(page.locator('.saved-scenario-pill')).toHaveCount(initialCount);

    // Escape closes inline save form cleanly without adding a pill
    await nameInput.press('Escape');
    await expect(page.locator('.scenario-save-form')).toHaveCount(0);
    await expect(page.locator('.saved-scenario-pill')).toHaveCount(initialCount);
  });

  test('V131-07: Escape key closes ExportModal, AssumptionsModal, FeedbackModal, and Month-Closed dialog', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    // ExportModal: Escape closes and clears any prior importStatus error
    await page.locator('.sidebar-meta-btn:has-text("Export")').click();
    const exportDialog = page.locator('[role="dialog"][aria-labelledby="export-modal-title"]');
    await expect(exportDialog).toBeVisible();
    await exportDialog.locator('input[type="file"]').setInputFiles({
      name: 'corrupt.json',
      mimeType: 'application/json',
      buffer: Buffer.from('{bad-json', 'utf8')
    });
    await expect(exportDialog.locator('.alert-error')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(exportDialog).toHaveCount(0);

    await page.locator('.sidebar-meta-btn:has-text("Export")').click();
    await expect(exportDialog).toBeVisible();
    await expect(exportDialog.locator('.alert-error')).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(exportDialog).toHaveCount(0);

    // AssumptionsModal: Escape closes
    await page.locator('.sidebar-meta-btn:has-text("ATO Rates & Math")').click();
    const assumptionsDialog = page.locator('[role="dialog"][aria-labelledby="assumptions-modal-title"]');
    await expect(assumptionsDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(assumptionsDialog).toHaveCount(0);

    // FeedbackModal: Escape closes
    await page.locator('.sidebar-meta-btn:has-text("Feedback & Ideas")').click();
    const feedbackDialog = page.locator('[role="dialog"][aria-labelledby="feedback-modal-title"]');
    await expect(feedbackDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(feedbackDialog).toHaveCount(0);

    // Month-Closed celebration dialog: Escape closes
    await page.locator('button.btn-close-month').click();
    const monthClosedDialog = page.locator('[role="dialog"][aria-labelledby="month-closed-title"]');
    await expect(monthClosedDialog).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(monthClosedDialog).toHaveCount(0);
  });

  test('V131-08: Mobile Tools menu closes on Escape (restoring focus) and outside pointerdown click', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    const toolsBtn = page.locator('button.mobile-tools-btn');
    const toolsMenu = page.locator('.mobile-tools-menu');

    // Open menu, then press Escape -> closes and restores focus to .mobile-tools-btn
    await toolsBtn.click();
    await expect(toolsMenu).toBeVisible();
    await expect(toolsBtn).toHaveAttribute('aria-expanded', 'true');

    await page.keyboard.press('Escape');
    await expect(toolsMenu).toHaveCount(0);
    await expect(toolsBtn).toHaveAttribute('aria-expanded', 'false');
    await expect(toolsBtn).toBeFocused();

    // Re-open menu, then click outside (.month-pill-label) -> pointerdown closes menu
    await toolsBtn.click();
    await expect(toolsMenu).toBeVisible();
    await page.locator('.month-pill-label').click();
    await expect(toolsMenu).toHaveCount(0);
    await expect(toolsBtn).toHaveAttribute('aria-expanded', 'false');
  });

  test('V131-09: DesktopSidebar Free & Local-First status pill is keyboard focusable and Enter opens AboutModal', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    const statusBtn = page.locator('button.sidebar-status-btn');
    await expect(statusBtn).toBeVisible();
    await expect(statusBtn.locator('.sidebar-status-label')).toHaveText('Free · 100% Local-First');
    await expect(statusBtn.locator('.sidebar-status-bar')).toBeVisible();

    // Keyboard focus + Enter activates button and opens AboutModal
    await statusBtn.focus();
    await expect(statusBtn).toBeFocused();
    await page.keyboard.press('Enter');

    await expect(page.locator('.about-modal')).toBeVisible();
    await expect(page.locator('#about-modal-title')).toHaveText('Project Tandem');

    // Back to App dismisses cleanly
    await page.locator('.about-modal button:has-text("Back to App")').click();
    await expect(page.locator('.about-modal')).toHaveCount(0);
  });

  test('V131-10: ExportModal CSV and JSON downloads trigger cleanly with RFC-4180 quoted currency', async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.locator('.sidebar-meta-btn:has-text("Export")').click();
    await expect(page.locator('[role="dialog"][aria-labelledby="export-modal-title"]')).toBeVisible();

    // Trigger CSV download and inspect contents
    const [csvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('button:has-text("Download CSV Report")').click()
    ]);
    expect(csvDownload.suggestedFilename()).toMatch(/^project-tandem-summary-\d{4}-\d{2}-\d{2}\.csv$/);

    const csvStream = await csvDownload.createReadStream();
    const csvChunks = [];
    for await (const chunk of csvStream) {
      csvChunks.push(chunk);
    }
    const csvText = Buffer.concat(csvChunks).toString('utf8');
    expect(csvText).toContain('PROJECT TANDEM - HOUSEHOLD FINANCIAL CLARITY REPORT');
    expect(csvText).toContain('Mode,Baseline');
    expect(csvText).toMatch(/"\$\d{1,3},\d{3}"/);
    expect(csvText).not.toContain('NaN');
    expect(csvText).not.toContain('undefined');

    // Trigger JSON backup download and verify payload parses cleanly
    const [jsonDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('button:has-text("Download JSON Backup")').click()
    ]);
    expect(jsonDownload.suggestedFilename()).toMatch(/^project-tandem-backup-\d{4}-\d{2}-\d{2}\.json$/);

    const jsonStream = await jsonDownload.createReadStream();
    const jsonChunks = [];
    for await (const chunk of jsonStream) {
      jsonChunks.push(chunk);
    }
    const parsedBackup = JSON.parse(Buffer.concat(jsonChunks).toString('utf8'));
    expect(parsedBackup.appName).toBe('Project Tandem');
    expect(parsedBackup.state.partners).toHaveLength(2);
    expect(Array.isArray(parsedBackup.state.expenses)).toBe(true);

    // Close ExportModal, enable What-If Mortgage Surge scenario, and verify scenario-mode CSV export
    await page.keyboard.press('Escape');
    await page.locator('.sidebar-nav-item:has-text("What-if")').click();
    await page.locator('.cat-filter-btn:has-text("Mortgage +$4,200")').click();

    await page.locator('.sidebar-meta-btn:has-text("Export")').click();
    const [scenCsvDownload] = await Promise.all([
      page.waitForEvent('download'),
      page.locator('button:has-text("Download CSV Report")').click()
    ]);
    const scenCsvStream = await scenCsvDownload.createReadStream();
    const scenCsvChunks = [];
    for await (const chunk of scenCsvStream) {
      scenCsvChunks.push(chunk);
    }
    const scenCsvText = Buffer.concat(scenCsvChunks).toString('utf8');
    expect(scenCsvText).toContain('Mode,What-If Scenario');
    expect(scenCsvText).toContain('Mortgage Surge,4200,monthly,Shared (50/50),"$4,200"');

    expect(errors).toEqual([]);
  });
});
