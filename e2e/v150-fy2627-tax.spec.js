import { test, expect } from '@playwright/test';

test.describe('Project Tandem v1.5.0 FY 2026-27 Tax & Marginal HELP Suite', () => {
  test('V150-01: AssumptionsModal renders dynamic FY 2026-27 tax brackets, marginal HELP rules, and both ATO links', async ({
    page
  }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.locator('.sidebar-meta-btn:has-text("ATO Rates & Math")').click();

    const dialog = page.locator('[role="dialog"][aria-labelledby="assumptions-modal-title"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('FY 2026–27 (15% Bracket & Marginal HELP Rates)');
    await expect(dialog).toContainText('2026-12-07');

    // Verify FY 2026-27 Resident Tax Brackets table
    const taxRows = dialog.locator('table.modal-table').nth(0).locator('tbody tr');
    await expect(taxRows).toHaveCount(5);
    await expect(taxRows.nth(0)).toContainText('$0 – $18,200');
    await expect(taxRows.nth(0)).toContainText('0%');
    await expect(taxRows.nth(0)).toContainText('Nil');

    await expect(taxRows.nth(1)).toContainText('$18,201 – $45,000');
    await expect(taxRows.nth(1)).toContainText('15%');
    await expect(taxRows.nth(1)).toContainText('15c for each $1 over $18,200');

    await expect(taxRows.nth(2)).toContainText('$45,001 – $135,000');
    await expect(taxRows.nth(2)).toContainText('30%');
    await expect(taxRows.nth(2)).toContainText('$4,020 + 30c for each $1 over $45,000');

    await expect(taxRows.nth(3)).toContainText('$135,001 – $190,000');
    await expect(taxRows.nth(3)).toContainText('37%');
    await expect(taxRows.nth(3)).toContainText('$31,020 + 37c for each $1 over $135,000');

    await expect(taxRows.nth(4)).toContainText('$190,001 and above');
    await expect(taxRows.nth(4)).toContainText('45%');
    await expect(taxRows.nth(4)).toContainText('$51,370 + 45c for each $1 over $190,000');

    // Verify FY 2026-27 Marginal HECS / HELP table and intro copy
    await expect(dialog).toContainText('marginal HELP system');
    await expect(dialog).toContainText('$69,528');

    const hecsRows = dialog.locator('table.modal-table').nth(1).locator('tbody tr');
    await expect(hecsRows).toHaveCount(4);
    await expect(hecsRows.nth(0)).toContainText('$0 – $69,528');
    await expect(hecsRows.nth(0)).toContainText('Nil');

    await expect(hecsRows.nth(1)).toContainText('$69,529 – $129,717');
    await expect(hecsRows.nth(1)).toContainText('15c for each $1 over $69,528');

    await expect(hecsRows.nth(2)).toContainText('$129,718 – $186,050');
    await expect(hecsRows.nth(2)).toContainText('$9,028 + 17c for each $1 over $129,717');

    await expect(hecsRows.nth(3)).toContainText('$186,051 and above');
    await expect(hecsRows.nth(3)).toContainText('10% of total repayment income');

    // Verify stale Stage 3 figures are absent
    const modalText = await dialog.innerText();
    expect(modalText).not.toContain('$4,288');
    expect(modalText).not.toContain('$31,288');
    expect(modalText).not.toContain('$51,638');
    expect(modalText).not.toContain('$54,435');

    // Verify both external ATO verification links
    const taxLink = dialog.locator('a.link-external:has-text("Verify tax rates on official ATO website")');
    await expect(taxLink).toHaveAttribute(
      'href',
      'https://www.ato.gov.au/tax-rates-and-codes/tax-rates-australian-residents'
    );
    await expect(taxLink).toHaveAttribute('target', '_blank');
    await expect(taxLink).toHaveAttribute('rel', 'noopener noreferrer');

    const hecsLink = dialog.locator(
      'a.link-external:has-text("Verify HELP repayment thresholds on ATO website")'
    );
    await expect(hecsLink).toHaveAttribute(
      'href',
      'https://www.ato.gov.au/tax-rates-and-codes/study-and-training-support-loans-rates-and-repayment-thresholds'
    );
    await expect(hecsLink).toHaveAttribute('target', '_blank');
    await expect(hecsLink).toHaveAttribute('rel', 'noopener noreferrer');

    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('V150-02: IncomeSection displays $0 below $69,528 and positive marginal HELP rate + monthly deduction at $100,000', async ({
    page
  }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.locator('.sidebar-nav-item:has-text("Income")').click();

    // Partner 2 (Sam) defaults to HECS ACTIVE
    const samCard = page.locator('.partner-card').nth(1);
    const samSalaryInput = samCard.locator('input[type="number"]').first();
    const samDeductionsInput = samCard.locator('input[placeholder*="WFH"]');
    const samSacrificeInput = samCard.locator('.super-config-box').nth(1).locator('input[type="number"]').first();
    const samHecsBox = samCard.locator('.super-config-box').nth(2);
    const samHecsToggle = samHecsBox.locator('button.pill-option');
    const samSummary = samCard.locator('.partner-calc-summary');

    await expect(samHecsToggle).toHaveText('HECS ACTIVE');
    await expect(samHecsToggle).toHaveAttribute('aria-pressed', 'true');

    // Clear default $500 deductions so repayment income equals gross salary directly
    await samDeductionsInput.fill('0');

    // At $65,000 (at or below $69,528 threshold): shows threshold notice and $0 compulsory repayment
    await samSalaryInput.fill('65000');
    await expect(samHecsBox).toContainText('At or below $69,528 threshold · $0 compulsory repayment');
    await expect(samSummary.locator('.summary-row:has-text("HECS / HELP Compulsory:")')).toHaveCount(0);

    // At $100,000: ($100,000 - $69,528) * 15% = $4,570.80/yr = $380.90/mo (~$381/mo), 4.6% effective
    await samSalaryInput.fill('100000');
    await expect(samHecsBox).toContainText('Compulsory Repayment: 4.6% effective (-$381 /mo)');

    const hecsSummaryRow = samSummary.locator('.summary-row:has-text("HECS / HELP Compulsory:")');
    await expect(hecsSummaryRow).toBeVisible();
    await expect(hecsSummaryRow).toContainText('-$381 /mo');

    // Verify ATO rule: adding $1,000/mo pre-tax salary sacrifice lowers ATO Tax & Medicare,
    // while HECS compulsory repayment remains unchanged at 4.6% effective (-$381 /mo)
    const taxRow = samSummary.locator('.summary-row:has-text("Estimated ATO Tax & Medicare:")');
    await expect(taxRow).toContainText('-$1,877 /mo');

    await samSacrificeInput.fill('1000');
    await expect(taxRow).toContainText('-$1,557 /mo');
    await expect(samHecsBox).toContainText('Compulsory Repayment: 4.6% effective (-$381 /mo)');
    await expect(hecsSummaryRow).toContainText('-$381 /mo');

    // Partner 1 (Alex): toggle HECS on and verify $65,000 vs $100,000 behavior as well
    const alexCard = page.locator('.partner-card').nth(0);
    const alexSalaryInput = alexCard.locator('input[type="number"]').first();
    const alexHecsBox = alexCard.locator('.super-config-box').nth(2);
    const alexHecsToggle = alexHecsBox.locator('button.pill-option');

    await expect(alexHecsToggle).toHaveText('NO HECS');
    await expect(alexHecsToggle).toHaveAttribute('aria-pressed', 'false');
    await alexHecsToggle.click();
    await expect(alexHecsToggle).toHaveText('HECS ACTIVE');
    await expect(alexHecsToggle).toHaveAttribute('aria-pressed', 'true');

    // Alex has +$3,600/yr extra dividend income and -$1,200/yr deductions -> +$2,400 net offset
    // $65,000 + $2,400 = $67,400 <= $69,528 -> $0 compulsory repayment
    await alexSalaryInput.fill('65000');
    await expect(alexHecsBox).toContainText('At or below $69,528 threshold · $0 compulsory repayment');

    // $100,000 + $2,400 = $102,400 -> ($102,400 - $69,528)*15% = $4,930.80/yr -> 4.8% effective (-$411 /mo)
    await alexSalaryInput.fill('100000');
    await expect(alexHecsBox).toContainText('Compulsory Repayment: 4.8% effective (-$411 /mo)');

    const bodyText = await page.innerText('body');
    expect(bodyText).not.toContain('NaN');
    expect(bodyText).not.toContain('Infinity');
    expect(bodyText).not.toContain('undefined');
    expect(errors).toEqual([]);
  });

  test('V150-03: Mobile viewport renders AssumptionsModal and IncomeSection HECS controls without overflow', async ({
    page
  }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');

    // Open AssumptionsModal via mobile tools menu and verify responsive rendering
    await page.locator('button.mobile-tools-btn').click();
    await page.locator('.mobile-tools-item:has-text("ATO Rates & Math")').click();

    const dialog = page.locator('[role="dialog"][aria-labelledby="assumptions-modal-title"]');
    await expect(dialog).toBeVisible();
    await expect(dialog).toContainText('$69,528');
    await expect(dialog).toContainText('$186,051 and above');

    const modalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(modalOverflow).toBe(false);

    await page.locator('.modal-footer button:has-text("Got it, Back to App")').click();
    await expect(dialog).toHaveCount(0);

    // Navigate to Income tab on mobile and verify HECS feedback renders without horizontal overflow
    await page.locator('.mobile-bottom-nav .mobile-nav-item:has-text("Income")').click();
    const samCard = page.locator('.partner-card').nth(1);
    await samCard.locator('input[type="number"]').first().fill('65000');
    await expect(samCard.locator('.super-config-box').nth(2)).toContainText(
      'At or below $69,528 threshold · $0 compulsory repayment'
    );

    const incomeOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth
    );
    expect(incomeOverflow).toBe(false);
    expect(errors).toEqual([]);
  });
});
