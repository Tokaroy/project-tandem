import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execSync } from 'node:child_process';
import {
  parseTranscriptJsonl,
  calculateTokenCosts,
  scanSourceForExternalApis,
  generateFinOpsRecommendations,
  formatLedgerMarkdown
} from './finops-core.js';

function parseCliArgs(argv) {
  const args = {
    transcript: null,
    appendLedger: false,
    json: false,
    help: false,
    label: 'FinOps Session Audit'
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (token === '--transcript') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('Missing path value for --transcript');
      }
      args.transcript = value;
      i += 1;
    } else if (token.startsWith('--transcript=')) {
      const value = token.slice('--transcript='.length);
      if (!value) {
        throw new Error('Missing path value for --transcript=');
      }
      args.transcript = value;
    } else if (token === '--append-ledger') {
      args.appendLedger = true;
    } else if (token === '--json') {
      args.json = true;
    } else if (token === '--label') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('Missing text value for --label');
      }
      args.label = value;
      i += 1;
    } else if (token.startsWith('--label=')) {
      const value = token.slice('--label='.length);
      if (!value) {
        throw new Error('Missing text value for --label=');
      }
      args.label = value;
    } else {
      throw new Error(`Unknown CLI option: ${token}`);
    }
  }

  return args;
}

function normalizePathKey(filePath) {
  const resolved = path.resolve(filePath);
  return process.platform === 'win32' ? resolved.toLowerCase() : resolved;
}

function findLatestTranscript() {
  const brainDir = path.join(os.homedir(), '.gemini', 'antigravity', 'brain');
  if (!fs.existsSync(brainDir)) return null;

  let latestPath = null;
  let latestMtime = -1;

  for (const entry of fs.readdirSync(brainDir, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const candidate = path.join(brainDir, entry.name, '.system_generated', 'logs', 'transcript.jsonl');
    if (fs.existsSync(candidate)) {
      const mtime = fs.statSync(candidate).mtimeMs;
      if (mtime > latestMtime) {
        latestMtime = mtime;
        latestPath = candidate;
      }
    }
  }

  return latestPath;
}

function mergeUsage(target, source) {
  for (const [modelId, stats] of Object.entries(source || {})) {
    if (!target[modelId]) {
      target[modelId] = { steps: 0, inputTokens: 0, outputTokens: 0, cacheReadTokens: 0 };
    }
    target[modelId].steps += stats.steps || 0;
    target[modelId].inputTokens += stats.inputTokens || 0;
    target[modelId].outputTokens += stats.outputTokens || 0;
    target[modelId].cacheReadTokens += stats.cacheReadTokens || 0;
  }
}

function collectSourceFiles(dirPath, rootDir) {
  const results = [];
  if (!fs.existsSync(dirPath)) return results;

  for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      results.push(...collectSourceFiles(fullPath, rootDir));
    } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
      results.push({
        path: path.relative(rootDir, fullPath).replace(/\\/g, '/'),
        content: fs.readFileSync(fullPath, 'utf8')
      });
    }
  }

  return results;
}

function collectCiSummary() {
  try {
    const raw = execSync(
      'gh run list --limit 20 --json status,conclusion,createdAt,updatedAt,workflowName',
      {
        encoding: 'utf8',
        timeout: 5000,
        stdio: ['ignore', 'pipe', 'ignore'],
        env: { ...process.env, GH_PROMPT_DISABLED: '1' }
      }
    );
    const runs = JSON.parse(raw);
    if (!Array.isArray(runs) || runs.length === 0) {
      return { available: true, recentRunCount: 0, totalMinutes: 0, summaryText: '0 recent GitHub Actions runs' };
    }
    let totalMs = 0;
    for (const run of runs) {
      const start = Date.parse(run.createdAt);
      const end = Date.parse(run.updatedAt);
      if (Number.isFinite(start) && Number.isFinite(end) && end > start) {
        totalMs += end - start;
      }
    }
    const totalMinutes = Number((totalMs / 60000).toFixed(1));
    return {
      available: true,
      recentRunCount: runs.length,
      totalMinutes,
      summaryText: `${runs.length} recent CI runs (~${totalMinutes} runner min) · Cloudflare Pages Free Tier (500 builds/mo)`
    };
  } catch {
    return {
      available: false,
      recentRunCount: 0,
      totalMinutes: 0,
      summaryText: 'gh unavailable · Cloudflare Pages Free Tier (500 builds/mo)'
    };
  }
}

function prependLedgerEntry(ledgerPath, entryMd) {
  const ledgerHeader =
    '# Project Tandem — FinOps Cost & Token Usage Ledger\n\n' +
    '> Automated ledger maintained by **Agent 4 (FinOps Engineer)** tracking real Antigravity transcript token usage, estimated USD/AUD spend, external API surface, and CI/Cloudflare usage.\n\n---\n\n';

  let existingBody = '';
  if (fs.existsSync(ledgerPath)) {
    const normalized = fs.readFileSync(ledgerPath, 'utf8').replace(/\r\n/g, '\n');
    existingBody = normalized
      .replace(/^# Project Tandem[^\n]*\n(?:>[^\n]*\n|\s*\n)*---\n+/, '')
      .replace(/^# Project Tandem[^\n]*\n(?:>[^\n]*\n|\s*\n)*/, '');
  }

  fs.mkdirSync(path.dirname(ledgerPath), { recursive: true });
  fs.writeFileSync(ledgerPath, ledgerHeader + entryMd + existingBody, 'utf8');
}

function run() {
  const args = parseCliArgs(process.argv.slice(2));
  if (args.help) {
    console.log(
      'Usage: node scripts/finops-audit.js [--transcript <path>] [--append-ledger] [--label <text>] [--json]'
    );
    return;
  }

  const cwd = process.cwd();
  const pricingPath = path.join(cwd, '.agents', 'finops', 'pricing.json');
  let pricingConfig = {};
  if (fs.existsSync(pricingPath)) {
    try {
      pricingConfig = JSON.parse(fs.readFileSync(pricingPath, 'utf8'));
    } catch (err) {
      throw new Error(`Invalid FinOps pricing config at ${pricingPath}: ${err.message}`);
    }
  }

  if (args.transcript) {
    if (!fs.existsSync(args.transcript) || !fs.statSync(args.transcript).isFile()) {
      throw new Error(`Transcript file not found: ${args.transcript}`);
    }
  }

  const transcriptPath = args.transcript || findLatestTranscript();
  const combinedUsage = {};
  const agentBreakdown = [];

  if (transcriptPath && fs.existsSync(transcriptPath)) {
    const mainRaw = fs.readFileSync(transcriptPath, 'utf8');
    const mainParsed = parseTranscriptJsonl(mainRaw);
    mergeUsage(combinedUsage, mainParsed.usageByModel);

    const mainCost = calculateTokenCosts(mainParsed.usageByModel, pricingConfig);
    agentBreakdown.push({
      role: 'Main Orchestrator / Builder (Agent 1)',
      requestedModel: 'main',
      steps: mainCost.totals.steps,
      totalTokens: mainCost.totals.totalTokens,
      totalUsd: mainCost.totals.totalUsd,
      totalAud: mainCost.totals.totalAud
    });

    const queue = [...mainParsed.childSubagents];
    const visitedPaths = new Set([normalizePathKey(transcriptPath)]);
    const visitedConversationIds = new Set();

    while (queue.length > 0) {
      const child = queue.shift();
      const childPathKey = normalizePathKey(child.localPath);
      const convId = child.conversationId || '';
      if (
        visitedPaths.has(childPathKey) ||
        (convId && visitedConversationIds.has(convId)) ||
        !fs.existsSync(child.localPath)
      ) {
        continue;
      }
      visitedPaths.add(childPathKey);
      if (convId) visitedConversationIds.add(convId);

      const childRaw = fs.readFileSync(child.localPath, 'utf8');
      const childParsed = parseTranscriptJsonl(childRaw);
      mergeUsage(combinedUsage, childParsed.usageByModel);

      const childCost = calculateTokenCosts(childParsed.usageByModel, pricingConfig);
      agentBreakdown.push({
        role: `${child.role} (${child.typeName})`,
        requestedModel: child.requestedModel,
        steps: childCost.totals.steps,
        totalTokens: childCost.totals.totalTokens,
        totalUsd: childCost.totals.totalUsd,
        totalAud: childCost.totals.totalAud
      });

      for (const nested of childParsed.childSubagents) {
        queue.push(nested);
      }
    }
  }

  const costSummary = calculateTokenCosts(combinedUsage, pricingConfig);
  const srcFiles = collectSourceFiles(path.join(cwd, 'src'), cwd);
  const apiScan = scanSourceForExternalApis(srcFiles);
  const ciSummary = collectCiSummary();

  const report = {
    generatedAt: new Date().toISOString(),
    label: args.label,
    transcriptPath: transcriptPath || null,
    costSummary,
    agentBreakdown,
    apiScan,
    ciSummary,
    recommendations: []
  };

  report.recommendations = generateFinOpsRecommendations(report, pricingConfig);

  if (args.appendLedger) {
    const ledgerPath = path.join(cwd, 'docs', 'FINOPS_LEDGER.md');
    prependLedgerEntry(ledgerPath, formatLedgerMarkdown(report));
  }

  if (args.json) {
    console.log(JSON.stringify(report, null, 2));
    return;
  }

  console.log('\n======================================================');
  console.log(' 💰 PROJECT TANDEM — AGENT 4 FINOPS TELEMETRY REPORT');
  console.log('======================================================');
  console.log(`Transcript : ${report.transcriptPath || 'none found'}`);
  console.log(
    `Tokens     : ${report.costSummary.totals.totalTokens.toLocaleString()} total (${report.costSummary.totals.inputTokens.toLocaleString()} in / ${report.costSummary.totals.outputTokens.toLocaleString()} out / ${report.costSummary.totals.cacheReadTokens.toLocaleString()} cached)`
  );
  console.log(`Cache Hit  : ${report.costSummary.totals.cacheHitRatioPct.toFixed(1)}%`);
  console.log(
    `Est. Cost  : $${report.costSummary.totals.totalUsd.toFixed(4)} USD (~$${report.costSummary.totals.totalAud.toFixed(4)} AUD)`
  );
  console.log(`API Calls  : ${report.apiScan.externalCallCount} external runtime call(s) in src/`);
  console.log(`Infra/CI   : ${report.ciSummary.summaryText}`);
  console.log('Agents     :');
  for (const ag of report.agentBreakdown) {
    console.log(
      `  - ${ag.role} [${ag.requestedModel}]: ${ag.steps} steps | $${ag.totalUsd.toFixed(4)} USD`
    );
  }
  console.log('Recommendations:');
  for (const rec of report.recommendations) {
    console.log(`  * ${rec}`);
  }
  if (args.appendLedger) {
    console.log('Ledger     : Updated docs/FINOPS_LEDGER.md');
  }
  console.log('======================================================\n');
}

try {
  run();
} catch (err) {
  console.error(`FinOps audit failed: ${err?.message || err}`);
  process.exit(1);
}
