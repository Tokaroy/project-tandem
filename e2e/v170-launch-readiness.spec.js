import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { test, expect } from '@playwright/test';
import { APP_VERSION } from '../src/config/version.ts';

const ROOT_DIR = process.cwd();
const INDEX_HTML_PATH = path.resolve(ROOT_DIR, 'index.html');
const DIST_INDEX_HTML_PATH = path.resolve(ROOT_DIR, 'dist', 'index.html');
const FEATURE_GRAPHIC_URL = 'https://project-tandem.pages.dev/store-assets/feature-graphic-1024x500.png';
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function extractScriptTags(html) {
  const tags = [];
  const regex = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
  let match;
  while ((match = regex.exec(html)) !== null) {
    tags.push({
      attrs: match[1] || '',
      body: (match[2] || '').trim()
    });
  }
  return tags;
}

function parseAttributes(attrString) {
  const attrs = new Map();
  const regex = /([a-zA-Z0-9_:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
  let match;
  while ((match = regex.exec(attrString)) !== null) {
    attrs.set(match[1].toLowerCase(), match[2] ?? match[3] ?? '');
  }
  return attrs;
}

function extractTagAttributes(html, tagName) {
  const results = [];
  const regex = new RegExp(`<${tagName}\\b([^>]*)>`, 'gi');
  let match;
  while ((match = regex.exec(html)) !== null) {
    results.push(parseAttributes(match[1] || ''));
  }
  return results;
}

function findMetaContent(metaTags, attrKey, attrValue) {
  const tag = metaTags.find((attrs) => attrs.get(attrKey) === attrValue);
  return tag?.get('content');
}

function readPngMetadata(filePath) {
  const buf = fs.readFileSync(filePath);
  const hasPngSignature = buf.length >= 24 && buf.subarray(0, 8).equals(PNG_SIGNATURE);
  const ihdrType = buf.subarray(12, 16).toString('ascii');
  const width = hasPngSignature ? buf.readUInt32BE(16) : 0;
  const height = hasPngSignature ? buf.readUInt32BE(20) : 0;
  return { size: buf.length, hasPngSignature, ihdrType, width, height };
}

test.describe('Project Tandem v1.7.0 — Public Web Launch Readiness E2E Suite', () => {
  test.beforeAll(() => {
    if (!fs.existsSync(DIST_INDEX_HTML_PATH)) {
      execSync('npx vite build', { cwd: ROOT_DIR, stdio: 'pipe' });
    }
  });

  test('V170-01: Source index.html and dist/index.html include canonical, Apple PWA, Open Graph, and Twitter Card metadata with zero inline scripts', async ({
    page
  }) => {
    for (const htmlPath of [INDEX_HTML_PATH, DIST_INDEX_HTML_PATH]) {
      expect(fs.existsSync(htmlPath), `Expected ${htmlPath} to exist`).toBe(true);
      const html = fs.readFileSync(htmlPath, 'utf8');

      // Zero inline <script> tags (strict CSP compliance)
      const scriptTags = extractScriptTags(html);
      expect(scriptTags.length).toBeGreaterThan(0);
      for (const tag of scriptTags) {
        expect(tag.attrs).toMatch(/\btype\s*=\s*["']module["']/i);
        expect(tag.attrs).toMatch(/\bsrc\s*=\s*["'][^"']+["']/i);
        expect(tag.body).toBe('');
      }

      const linkTags = extractTagAttributes(html, 'link');
      const metaTags = extractTagAttributes(html, 'meta');

      const canonical = linkTags.find((attrs) => attrs.get('rel') === 'canonical');
      expect(canonical?.get('href')).toBe('https://project-tandem.pages.dev/');

      const appleTouchIcon = linkTags.find((attrs) => attrs.get('rel') === 'apple-touch-icon');
      expect(appleTouchIcon?.get('sizes')).toBe('192x192');
      expect(appleTouchIcon?.get('href')).toBe('/icons/icon-192x192.png');

      expect(findMetaContent(metaTags, 'name', 'apple-mobile-web-app-title')).toBe('Tandem');

      // Open Graph metadata
      expect(findMetaContent(metaTags, 'property', 'og:title')).toBe(
        'Project Tandem — Household Financial Clarity'
      );
      expect(findMetaContent(metaTags, 'property', 'og:description')).toContain('100% local-first');
      expect(findMetaContent(metaTags, 'property', 'og:url')).toBe('https://project-tandem.pages.dev/');
      expect(findMetaContent(metaTags, 'property', 'og:image')).toBe(FEATURE_GRAPHIC_URL);
      expect(findMetaContent(metaTags, 'property', 'og:image:width')).toBe('1024');
      expect(findMetaContent(metaTags, 'property', 'og:image:height')).toBe('500');

      // Twitter Card metadata
      expect(findMetaContent(metaTags, 'name', 'twitter:card')).toBe('summary_large_image');
      expect(findMetaContent(metaTags, 'name', 'twitter:title')).toBe(
        'Project Tandem — Household Financial Clarity'
      );
      expect(findMetaContent(metaTags, 'name', 'twitter:description')).toContain('100% local-first');
      expect(findMetaContent(metaTags, 'name', 'twitter:image')).toBe(FEATURE_GRAPHIC_URL);
    }

    // Verify public/privacy.html and public/manifest.json are served and updated for v1.7.0
    const privacyRes = await page.request.get('/privacy.html');
    expect(privacyRes.status()).toBe(200);
    const privacyHtml = await privacyRes.text();
    expect(privacyHtml).toContain('December 7, 2026');
    expect(extractScriptTags(privacyHtml)).toHaveLength(0);

    const manifestRes = await page.request.get('/manifest.json');
    expect(manifestRes.status()).toBe(200);
    const manifest = await manifestRes.json();
    expect(manifest.screenshots.some((s) => s.src === '/screenshots/screenshot-mobile.png' && s.sizes === '1082x2402')).toBe(true);
    expect(manifest.screenshots.some((s) => s.src === '/screenshots/screenshot-desktop.png' && s.sizes === '1024x500')).toBe(true);
  });

  test('V170-02: Store assets, PWA screenshots, and touch icons exist, are non-empty, and match valid PNG signatures & dimensions', () => {
    const expectedAssets = [
      { relPath: 'public/store-assets/app-icon-512x512.png', width: 512, height: 512 },
      { relPath: 'public/store-assets/feature-graphic-1024x500.png', width: 1024, height: 500 },
      { relPath: 'public/store-assets/screenshot-1-overview.png', width: 1082, height: 2402 },
      { relPath: 'public/store-assets/screenshot-2-income.png', width: 1082, height: 2402 },
      { relPath: 'public/store-assets/screenshot-3-expenses.png', width: 1082, height: 2402 },
      { relPath: 'public/store-assets/screenshot-4-scenario.png', width: 1082, height: 2402 },
      { relPath: 'public/store-assets/screenshot-5-property-planner.png', width: 1082, height: 2402 },
      { relPath: 'public/screenshots/screenshot-desktop.png', width: 1024, height: 500 },
      { relPath: 'public/screenshots/screenshot-mobile.png', width: 1082, height: 2402 },
      { relPath: 'public/icons/icon-192x192.png', width: 192, height: 192 },
      { relPath: 'public/icons/icon-512x512.png', width: 512, height: 512 }
    ];

    for (const asset of expectedAssets) {
      const fullPath = path.resolve(ROOT_DIR, asset.relPath);
      expect(fs.existsSync(fullPath), `Missing PNG asset: ${asset.relPath}`).toBe(true);

      const meta = readPngMetadata(fullPath);
      expect(meta.size, `Empty PNG asset: ${asset.relPath}`).toBeGreaterThan(1000);
      expect(meta.hasPngSignature, `Invalid PNG header for ${asset.relPath}`).toBe(true);
      expect(meta.ihdrType, `Invalid IHDR chunk for ${asset.relPath}`).toBe('IHDR');
      expect(meta.width, `Unexpected width for ${asset.relPath}`).toBe(asset.width);
      expect(meta.height, `Unexpected height for ${asset.relPath}`).toBe(asset.height);
    }
  });

  test('V170-03: Desktop (1280x800) AboutModal + FeedbackModal full submission, GitHub Issue URL, clipboard copy & reset flow with zero external fetch/XHR', async ({
    page,
    context
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    const recordedRequests = [];

    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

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

    // 1. Open AboutModal from DesktopSidebar status button
    await page.locator('.sidebar-status-btn').click();
    const aboutModal = page.locator('.about-modal');
    await expect(aboutModal).toBeVisible();
    await expect(aboutModal.locator('#about-modal-title')).toHaveText('Project Tandem');

    // Verify external links have strict tabnabbing protection
    const privacyLink = aboutModal.locator('a:has-text("Privacy Policy")');
    await expect(privacyLink).toHaveAttribute('href', '/privacy.html');
    await expect(privacyLink).toHaveAttribute('target', '_blank');
    await expect(privacyLink).toHaveAttribute('rel', 'noopener noreferrer');

    const githubLink = aboutModal.locator('a:has-text("Open Source on GitHub")');
    await expect(githubLink).toHaveAttribute('href', 'https://github.com/ibram-saleeb/project-tandem');
    await expect(githubLink).toHaveAttribute('target', '_blank');
    await expect(githubLink).toHaveAttribute('rel', 'noopener noreferrer');

    // 2. Click "Share Project Tandem" -> clipboard fallback updates button to "Link Copied!"
    const shareBtn = aboutModal.locator('.about-share-btn');
    await expect(shareBtn).toContainText('Share Project Tandem');
    await shareBtn.click();
    await expect(shareBtn).toContainText('Link Copied!');
    const copiedAppUrl = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedAppUrl).toBe('https://project-tandem.pages.dev');

    // 3. Hand off to FeedbackModal via "Vote on Next Features"
    await aboutModal.locator('button:has-text("Vote on Next Features")').click();
    await expect(aboutModal).toHaveCount(0);

    const feedbackModal = page.locator('.feedback-modal');
    await expect(feedbackModal).toBeVisible();

    // Verify shipped features are excluded from roadmap choices
    const feedbackText = await feedbackModal.innerText();
    expect(feedbackText).not.toContain('RBA Rate Hike');
    expect(feedbackText).not.toContain('Super Co-Contribution');
    expect(feedbackText).not.toContain('Parental Leave');
    expect(feedbackText).not.toContain('Property Purchase');

    // 4. Vote on 2 roadmap features and verify aria-pressed states
    const hecsChip = feedbackModal.locator('.chip-button:has-text("HECS/HELP Indexation")');
    const offsetChip = feedbackModal.locator('.chip-button:has-text("Mortgage Offset")');
    const pdfChip = feedbackModal.locator('.chip-button:has-text("PDF Bank-Ready")');

    await expect(hecsChip).toHaveAttribute('aria-pressed', 'false');
    await hecsChip.click();
    await offsetChip.click();
    await expect(hecsChip).toHaveAttribute('aria-pressed', 'true');
    await expect(offsetChip).toHaveAttribute('aria-pressed', 'true');
    await expect(pdfChip).toHaveAttribute('aria-pressed', 'false');

    // 5. Select star rating 4/5 and verify aria-pressed
    const star4Btn = feedbackModal.locator('button[aria-label="Rate 4 out of 5 stars"]');
    const star5Btn = feedbackModal.locator('button[aria-label="Rate 5 out of 5 stars"]');
    await expect(star5Btn).toHaveAttribute('aria-pressed', 'true');
    await star4Btn.click();
    await expect(star4Btn).toHaveAttribute('aria-pressed', 'true');
    await expect(star5Btn).toHaveAttribute('aria-pressed', 'false');
    await expect(feedbackModal).toContainText('(4 / 5)');

    // 6. Enter optional comment and submit
    const commentBox = feedbackModal.locator('#feedback-comment');
    await commentBox.fill('Love the FY 2026-27 math and zero-account privacy.');
    await feedbackModal.locator('button[type="submit"]:has-text("Prepare Feedback")').click();

    // 7. Verify "Feedback Ready to Send" view and pre-filled GitHub Issue link
    await expect(feedbackModal.locator('h3:has-text("Feedback Ready to Send")')).toBeVisible();
    const issueAnchor = feedbackModal.locator('a.feedback-action-link:has-text("Send via GitHub Issue")');
    await expect(issueAnchor).toBeVisible();
    await expect(issueAnchor).toHaveAttribute('target', '_blank');
    await expect(issueAnchor).toHaveAttribute('rel', 'noopener noreferrer');

    const issueHref = await issueAnchor.getAttribute('href');
    expect(issueHref).toMatch(/^https:\/\/github\.com\/ibram-saleeb\/project-tandem\/issues\/new\?/);
    const parsedIssueUrl = new URL(issueHref);
    expect(parsedIssueUrl.searchParams.get('labels')).toBe('feedback');
    expect(parsedIssueUrl.searchParams.get('title')).toBe(`[Feedback] 4/5 — Project Tandem v${APP_VERSION}`);

    const issueBody = parsedIssueUrl.searchParams.get('body') || '';
    expect(issueBody).toContain(`Tandem App Feedback (v${APP_VERSION}):`);
    expect(issueBody).toContain('- Rating: 4/5');
    expect(issueBody).toContain('HECS/HELP Indexation & Debt Freedom Countdown');
    expect(issueBody).toContain('Mortgage Offset & Extra Repayment Simulator');
    expect(issueBody).toContain('Love the FY 2026-27 math and zero-account privacy.');

    // 8. Copy Feedback Summary to clipboard
    const copySummaryBtn = feedbackModal.locator('button:has-text("Copy Feedback Summary")');
    await copySummaryBtn.click();
    await expect(feedbackModal.locator('button:has-text("Copied to Clipboard")')).toBeVisible();
    const copiedSummary = await page.evaluate(() => navigator.clipboard.readText());
    expect(copiedSummary.replace(/\r\n/g, '\n')).toBe(issueBody);

    // 9. Done closes modal and resets form state on reopen
    await feedbackModal.locator('button:has-text("Done")').click();
    await expect(feedbackModal).toHaveCount(0);

    await page.locator('.sidebar-meta-btn:has-text("Feedback & Ideas")').click();
    await expect(feedbackModal).toBeVisible();
    await expect(feedbackModal.locator('form.feedback-form')).toBeVisible();
    await expect(feedbackModal.locator('h3:has-text("Feedback Ready to Send")')).toHaveCount(0);
    await expect(feedbackModal.locator('button[aria-label="Rate 5 out of 5 stars"]')).toHaveAttribute(
      'aria-pressed',
      'true'
    );
    await expect(feedbackModal.locator('.chip-button[aria-pressed="true"]')).toHaveCount(0);
    await expect(feedbackModal.locator('#feedback-comment')).toHaveValue('');

    await page.keyboard.press('Escape');
    await expect(feedbackModal).toHaveCount(0);

    // Zero external fetch/XHR calls and zero runtime errors
    const externalFetchOrXhr = recordedRequests.filter(
      (req) =>
        (req.resourceType === 'fetch' || req.resourceType === 'xhr') &&
        new URL(req.url).origin !== localOrigin
    );
    expect(externalFetchOrXhr).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('V170-04: Mobile (390x844) responsive AboutModal + FeedbackModal flow without horizontal overflow or external requests', async ({
    page,
    context
  }) => {
    const pageErrors = [];
    const consoleErrors = [];
    const recordedRequests = [];

    await context.grantPermissions(['clipboard-read', 'clipboard-write']);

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

    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/');
    const localOrigin = new URL(page.url()).origin;

    // Open AboutModal via mobile Tools menu
    await page.locator('button.mobile-tools-btn').click();
    await page.locator('.mobile-tools-item:has-text("Free & Local-First")').click();

    const aboutModal = page.locator('.about-modal');
    await expect(aboutModal).toBeVisible();

    const aboutBox = await aboutModal.boundingBox();
    expect(aboutBox).not.toBeNull();
    expect(aboutBox.width).toBeLessThanOrEqual(390);
    const overflowDuringAbout = await page.evaluate(
      () => document.documentElement.scrollWidth > document.documentElement.clientWidth
    );
    expect(overflowDuringAbout).toBe(false);

    // Share link fallback works cleanly on mobile
    const shareBtn = aboutModal.locator('.about-share-btn');
    await shareBtn.click();
    await expect(shareBtn).toContainText('Link Copied!');

    // Transition to FeedbackModal
    await aboutModal.locator('button:has-text("Vote on Next Features")').click();
    await expect(aboutModal).toHaveCount(0);

    const feedbackModal = page.locator('.feedback-modal');
    await expect(feedbackModal).toBeVisible();

    const feedbackBox = await feedbackModal.boundingBox();
    expect(feedbackBox).not.toBeNull();
    expect(feedbackBox.width).toBeLessThanOrEqual(390);

    const couplesChip = feedbackModal.locator('.chip-button:has-text("Encrypted Couples Sync")');
    await couplesChip.click();
    await expect(couplesChip).toHaveAttribute('aria-pressed', 'true');

    const star3Btn = feedbackModal.locator('button[aria-label="Rate 3 out of 5 stars"]');
    await star3Btn.click();
    await expect(star3Btn).toHaveAttribute('aria-pressed', 'true');

    await feedbackModal.locator('#feedback-comment').fill('Works great on iPhone viewport.');
    await feedbackModal.locator('button[type="submit"]:has-text("Prepare Feedback")').click();

    await expect(feedbackModal.locator('h3:has-text("Feedback Ready to Send")')).toBeVisible();
    const issueAnchor = feedbackModal.locator('a.feedback-action-link:has-text("Send via GitHub Issue")');
    await expect(issueAnchor).toHaveAttribute('target', '_blank');
    await expect(issueAnchor).toHaveAttribute('rel', 'noopener noreferrer');
    const href = await issueAnchor.getAttribute('href');
    expect(href).toContain('https://github.com/ibram-saleeb/project-tandem/issues/new?');

    await feedbackModal.locator('button:has-text("Copy Feedback Summary")').click();
    await expect(feedbackModal.locator('button:has-text("Copied to Clipboard")')).toBeVisible();

    await feedbackModal.locator('button:has-text("Done")').click();
    await expect(feedbackModal).toHaveCount(0);

    const externalFetchOrXhr = recordedRequests.filter(
      (req) =>
        (req.resourceType === 'fetch' || req.resourceType === 'xhr') &&
        new URL(req.url).origin !== localOrigin
    );
    expect(externalFetchOrXhr).toEqual([]);
    expect(pageErrors).toEqual([]);
    expect(consoleErrors).toEqual([]);
  });

  test('V170-05: AboutModal navigator.share AbortError does not falsely copy, while NotAllowedError falls back to clipboard copy', async ({
    page,
    context
  }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.addInitScript(() => {
      let mode = 'abort';
      window.__setShareTestMode = (nextMode) => {
        mode = nextMode;
      };
      Object.defineProperty(navigator, 'share', {
        configurable: true,
        value: async () => {
          if (mode === 'abort') {
            throw new DOMException('Share cancelled', 'AbortError');
          }
          throw new DOMException('Permission denied', 'NotAllowedError');
        }
      });
    });

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto('/');

    await page.locator('.sidebar-status-btn').click();
    const aboutModal = page.locator('.about-modal');
    const shareBtn = aboutModal.locator('.about-share-btn');

    // AbortError: user cancelled native share sheet -> do not falsely report Link Copied!
    await shareBtn.click();
    await expect(shareBtn).toContainText('Share Project Tandem');

    // NotAllowedError: share unavailable/denied -> fall back cleanly to clipboard copy
    await page.evaluate(() => window.__setShareTestMode('not-allowed'));
    await shareBtn.click();
    await expect(shareBtn).toContainText('Link Copied!');
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied).toBe('https://project-tandem.pages.dev');
  });
});
