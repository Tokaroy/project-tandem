import { chromium } from '@playwright/test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const rootDir = path.resolve(__dirname, '..');
const outDir = path.join(rootDir, 'public', 'store-assets');

if (!fs.existsSync(outDir)) {
  fs.mkdirSync(outDir, { recursive: true });
}

async function main() {
  console.log('🎨 Starting Editorial Warm Paper Google Play Store Asset & Screenshot Generation...');

  let server;
  let browser;

  try {
    // Start Vite local dev server in background on dedicated asset-gen port
    server = await createServer({
      root: rootDir,
      server: { port: 5199 }
    });
    await server.listen();
    const serverUrl = 'http://localhost:5199';
    console.log(`🌐 Local app server running at ${serverUrl}`);

    browser = await chromium.launch();
    const context = await browser.newContext({
      viewport: { width: 412, height: 915 },
      deviceScaleFactor: 2.625
    });

    // 1. Generate 512x512 & 192x192 Deep Forest Ink Bookcloth App Icons
    console.log('🖌️ Generating 512x512 & 192x192 Editorial Forest Ink App Icons...');
    const iconPage = await browser.newPage();
    await iconPage.setViewportSize({ width: 512, height: 512 });

    const iconHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          html, body, .icon-container {
            width: 100%;
            height: 100%;
          }
          body {
            background: #165B46;
            display: flex;
            align-items: center;
            justify-content: center;
            overflow: hidden;
          }
          .icon-container {
            position: relative;
            background: linear-gradient(145deg, #1A6B53 0%, #165B46 52%, #0F4333 100%);
            display: flex;
            align-items: center;
            justify-content: center;
          }
          .icon-ring-hairline {
            position: absolute;
            inset: 8%;
            border-radius: 22%;
            border: 1px solid rgba(246, 244, 239, 0.14);
            pointer-events: none;
          }
          .logo-svg {
            width: 64%;
            height: 64%;
            position: relative;
            z-index: 2;
          }
        </style>
      </head>
      <body>
        <div class="icon-container">
          <div class="icon-ring-hairline"></div>
          <svg class="logo-svg" viewBox="0 0 100 100" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M 28 50 C 28 32, 42 22, 58 22 C 74 22, 84 34, 84 50 C 84 66, 72 78, 54 78" stroke="#F6F4EF" stroke-width="10" stroke-linecap="round" />
            <path d="M 72 50 C 72 68, 58 78, 42 78 C 26 78, 16 66, 16 50 C 16 34, 28 22, 46 22" stroke="#E29268" stroke-width="10" stroke-linecap="round" />
            <circle cx="50" cy="50" r="6.5" fill="#F6F4EF" />
          </svg>
        </div>
      </body>
      </html>
    `;

    await iconPage.setContent(iconHtml);
    const iconPath = path.join(outDir, 'app-icon-512x512.png');
    await iconPage.screenshot({ path: iconPath, type: 'png' });
    fs.copyFileSync(iconPath, path.join(rootDir, 'public', 'icons', 'icon-512x512.png'));

    await iconPage.setViewportSize({ width: 192, height: 192 });
    const icon192Path = path.join(rootDir, 'public', 'icons', 'icon-192x192.png');
    await iconPage.screenshot({ path: icon192Path, type: 'png' });
    await iconPage.close();

    // 2. Generate 1024x500 Editorial Warm Paper Feature Graphic PNG (+ OG / desktop screenshot)
    console.log('📰 Generating 1024x500 Editorial Warm Paper Feature Graphic PNG...');
    const featurePage = await browser.newPage();
    await featurePage.setViewportSize({ width: 1024, height: 500 });

    const featureHtml = `
      <!DOCTYPE html>
      <html>
      <head>
        <meta charset="utf-8">
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
        <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Newsreader:opsz,wght@6..72,500;6..72,600&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
        <style>
          * { box-sizing: border-box; margin: 0; padding: 0; }
          body {
            width: 1024px;
            height: 500px;
            background: #F6F4EF;
            font-family: 'Plus Jakarta Sans', -apple-system, sans-serif;
            color: #151A17;
            display: flex;
            align-items: center;
            justify-content: space-between;
            padding: 0 64px;
            overflow: hidden;
            position: relative;
          }
          .top-rule {
            position: absolute;
            top: 0;
            left: 0;
            right: 0;
            height: 6px;
            background: #165B46;
            z-index: 3;
          }
          .paper-grain {
            position: absolute;
            inset: 0;
            background-image: radial-gradient(rgba(20, 25, 22, 0.045) 1px, transparent 1px);
            background-size: 32px 32px;
            pointer-events: none;
          }
          .left-col {
            max-width: 530px;
            position: relative;
            z-index: 2;
          }
          .badge {
            display: inline-flex;
            align-items: center;
            gap: 8px;
            background: rgba(22, 91, 70, 0.08);
            border: 1px solid rgba(22, 91, 70, 0.2);
            color: #165B46;
            font-family: 'IBM Plex Mono', monospace;
            font-size: 11.5px;
            font-weight: 500;
            padding: 6px 13px;
            border-radius: 9999px;
            margin-bottom: 18px;
            letter-spacing: 0.08em;
            text-transform: uppercase;
          }
          h1 {
            font-family: 'Newsreader', Georgia, serif;
            font-size: 50px;
            font-weight: 500;
            line-height: 1.08;
            letter-spacing: -0.025em;
            color: #151A17;
            margin-bottom: 14px;
          }
          p {
            font-size: 17.5px;
            color: #4E5852;
            line-height: 1.5;
            margin-bottom: 24px;
          }
          .pills {
            display: flex;
            gap: 10px;
            flex-wrap: wrap;
          }
          .pill {
            background: #FFFFFF;
            border: 1px solid rgba(20, 25, 22, 0.12);
            padding: 8px 15px;
            border-radius: 9999px;
            font-size: 13px;
            font-weight: 600;
            color: #151A17;
            box-shadow: 0 2px 6px rgba(20, 25, 22, 0.04);
          }
          .right-col {
            position: relative;
            z-index: 2;
            display: flex;
            align-items: center;
          }
          .card-preview {
            background: #FFFFFF;
            border: 1px solid rgba(20, 25, 22, 0.1);
            border-radius: 16px;
            padding: 24px 26px;
            width: 348px;
            box-shadow: 0 16px 36px rgba(20, 25, 22, 0.08);
          }
          .card-header {
            font-family: 'IBM Plex Mono', monospace;
            font-size: 11px;
            font-weight: 500;
            color: #636D67;
            letter-spacing: 0.09em;
            text-transform: uppercase;
            margin-bottom: 8px;
          }
          .card-hero-num {
            font-family: 'Plus Jakarta Sans', sans-serif;
            font-size: 36px;
            font-weight: 700;
            color: #165B46;
            font-variant-numeric: tabular-nums;
            letter-spacing: -0.03em;
            margin-bottom: 14px;
          }
          .proportion-bar {
            height: 8px;
            width: 100%;
            border-radius: 999px;
            overflow: hidden;
            display: flex;
            gap: 2px;
            margin-bottom: 18px;
            background: #EFECE5;
          }
          .seg-fixed { width: 34%; background: #B45A2D; }
          .seg-flex { width: 18%; background: #8A938E; }
          .seg-savings { width: 11%; background: #3D8B74; }
          .seg-free { flex: 1; background: #165B46; }
          .card-row {
            display: flex;
            justify-content: space-between;
            align-items: baseline;
            font-size: 13.5px;
            color: #4E5852;
            padding: 9px 0;
            border-top: 1px solid rgba(20, 25, 22, 0.08);
          }
          .card-row strong {
            font-variant-numeric: tabular-nums;
            font-weight: 600;
            color: #151A17;
          }
        </style>
      </head>
      <body>
        <div class="top-rule"></div>
        <div class="paper-grain"></div>

        <div class="left-col">
          <div class="badge">AU &middot; FY 2026&ndash;27 TAX, SUPER &amp; STAMP DUTY</div>
          <h1>Project Tandem</h1>
          <p>Shared financial clarity, super optimization, and 8-state property planning for Australian couples.</p>
          <div class="pills">
            <div class="pill">100% Local-First</div>
            <div class="pill">Free Forever</div>
            <div class="pill">8-State Stamp Duty</div>
          </div>
        </div>

        <div class="right-col">
          <div class="card-preview">
            <div class="card-header">Monthly Household Surplus</div>
            <div class="card-hero-num">+$6,392 /mo</div>
            <div class="proportion-bar">
              <div class="seg-fixed"></div>
              <div class="seg-flex"></div>
              <div class="seg-savings"></div>
              <div class="seg-free"></div>
            </div>
            <div class="card-row">
              <span>Take-Home Income</span>
              <strong>$13,259</strong>
            </div>
            <div class="card-row">
              <span>Regular Outgoings</span>
              <strong>$6,867</strong>
            </div>
            <div class="card-row">
              <span>Employer Super (12% SG)</span>
              <strong style="color: #165B46;">$2,050</strong>
            </div>
          </div>
        </div>
      </body>
      </html>
    `;

    await featurePage.setContent(featureHtml, { waitUntil: 'networkidle' });
    await featurePage.evaluate(() => document.fonts.ready);
    const featurePath = path.join(outDir, 'feature-graphic-1024x500.png');
    await featurePage.screenshot({ path: featurePath, type: 'png' });
    fs.copyFileSync(featurePath, path.join(rootDir, 'public', 'screenshots', 'screenshot-desktop.png'));
    await featurePage.close();

    // 3. Generate High-Res Phone Screenshots (1082x2402) from Live App
    console.log('📱 Capturing Editorial Warm Paper Phone Screenshots (1082x2402) from live app...');
    const appPage = await context.newPage();
    await appPage.goto(serverUrl, { waitUntil: 'networkidle' });
    await appPage.evaluate(() => document.fonts.ready);

    // Screenshot 1: Overview Tab (Month)
    const overviewShotPath = path.join(outDir, 'screenshot-1-overview.png');
    await appPage.screenshot({ path: overviewShotPath, type: 'png' });
    fs.copyFileSync(overviewShotPath, path.join(rootDir, 'public', 'screenshots', 'screenshot-mobile.png'));

    // Screenshot 2: Income Tab
    const incomeTab = appPage.locator('.mobile-bottom-nav .mobile-nav-item').nth(1);
    await incomeTab.click({ force: true });
    await appPage.waitForTimeout(900);
    await appPage.screenshot({
      path: path.join(outDir, 'screenshot-2-income.png'),
      type: 'png'
    });

    // Screenshot 3: Expenses Tab (wait for lazy Recharts donut animation to finish)
    const expenseTab = appPage.locator('.mobile-bottom-nav .mobile-nav-item').nth(2);
    await expenseTab.click({ force: true });
    await appPage.locator('.recharts-pie-sector').first().waitFor({ state: 'visible' });
    await appPage.waitForTimeout(1100);
    await appPage.screenshot({
      path: path.join(outDir, 'screenshot-3-expenses.png'),
      type: 'png'
    });

    // Screenshot 4: Scenario Tab (What-if top view)
    const scenarioTab = appPage.locator('.mobile-bottom-nav .mobile-nav-item').nth(3);
    await scenarioTab.click({ force: true });
    await appPage.waitForTimeout(500);
    await appPage.screenshot({
      path: path.join(outDir, 'screenshot-4-scenario.png'),
      type: 'png'
    });

    // Screenshot 5: v1.8.0 8-State Property Purchase & Stamp Duty Planner
    const plannerCard = appPage.locator('.property-planner-card');
    await plannerCard.scrollIntoViewIfNeeded();
    await appPage.evaluate(() => {
      document.querySelector('.property-planner-card')?.scrollIntoView({ block: 'start', behavior: 'instant' });
    });
    await appPage.waitForTimeout(450);
    await appPage.screenshot({
      path: path.join(outDir, 'screenshot-5-property-planner.png'),
      type: 'png'
    });

    await appPage.close();

    console.log('🎉 ALL Editorial Warm Paper Store & PWA Assets Generated:');
    console.log(' - public/store-assets/app-icon-512x512.png (512x512 App Icon)');
    console.log(' - public/icons/icon-512x512.png & icon-192x192.png');
    console.log(' - public/store-assets/feature-graphic-1024x500.png (1024x500 Banner / OG Image)');
    console.log(' - public/store-assets/screenshot-1-overview.png (1082x2402 Mobile Overview)');
    console.log(' - public/store-assets/screenshot-2-income.png (1082x2402 Mobile Income)');
    console.log(' - public/store-assets/screenshot-3-expenses.png (1082x2402 Mobile Spending)');
    console.log(' - public/store-assets/screenshot-4-scenario.png (1082x2402 Mobile What-if)');
    console.log(' - public/store-assets/screenshot-5-property-planner.png (1082x2402 Property Planner)');
  } finally {
    await browser?.close();
    await server?.close();
  }
}

main().catch((err) => {
  console.error('❌ Error generating assets:', err);
  process.exit(1);
});
