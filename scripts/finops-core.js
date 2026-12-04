function stripJsonQuotes(value) {
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed.slice(1, -1);
    }
  }
  return trimmed;
}

function toNonNegativeFinite(value) {
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? num : 0;
}

function normalizeComparablePath(localPath) {
  if (!localPath) return '';
  return /^[A-Za-z]:/.test(localPath) ? localPath.toLowerCase() : localPath;
}

function extractLeadingJsonObject(text) {
  const start = text.indexOf('{');
  if (start === -1) return null;

  let depth = 0;
  let inString = false;
  let escaped = false;

  for (let i = start; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
      if (depth === 0) {
        return text.slice(start, i + 1);
      }
    }
  }

  return null;
}

function extractSubagentCreationInfo(content) {
  if (typeof content !== 'string' || !content.includes('logAbsoluteUri')) {
    return null;
  }

  // Only match actual subagent creation tool outputs (optional timestamp headers +
  // "Created the following subagent:" or direct JSON), never run_command/read_file logs.
  const match = content.match(
    /^(?:(?:Created|Completed) At:[^\r\n]*\r?\n)*(?:Created the following subagent:\s*)?(\{[\s\S]*)/
  );
  if (!match) return null;

  const jsonSlice = extractLeadingJsonObject(match[1]);
  if (!jsonSlice) return null;

  try {
    const info = JSON.parse(jsonSlice);
    if (info && typeof info === 'object' && typeof info.logAbsoluteUri === 'string' && info.logAbsoluteUri) {
      return info;
    }
  } catch {
    return null;
  }
  return null;
}

export function uriToLocalPath(uri) {
  if (typeof uri !== 'string' || !uri) return '';
  if (!uri.startsWith('file://')) return uri;
  try {
    const parsed = new URL(uri);
    let pathname = decodeURIComponent(parsed.pathname);
    if (/^\/[A-Za-z]:/.test(pathname)) {
      pathname = pathname.slice(1);
    }
    return pathname;
  } catch {
    return uri.replace(/^file:\/\/\/?/, '');
  }
}

/**
 * Parses an Antigravity transcript.jsonl file, aggregating per-model token telemetry
 * and extracting spawned child subagent log references.
 */
export function parseTranscriptJsonl(jsonlText) {
  const usageByModel = {};
  const childSubagents = [];
  const pendingInvocations = [];
  const seenChildKeys = new Set();
  const seenConversationIds = new Set();

  if (typeof jsonlText !== 'string' || !jsonlText.trim()) {
    return { usageByModel, childSubagents, stepCount: 0 };
  }

  const lines = jsonlText.split(/\r?\n/);
  let stepCount = 0;

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }

    if (!entry || typeof entry !== 'object') continue;

    if (entry.model) {
      stepCount += 1;
      const modelId = String(entry.model);
      if (!usageByModel[modelId]) {
        usageByModel[modelId] = {
          steps: 0,
          inputTokens: 0,
          outputTokens: 0,
          cacheReadTokens: 0
        };
      }
      usageByModel[modelId].steps += 1;
      usageByModel[modelId].inputTokens += toNonNegativeFinite(entry.input_tokens);
      usageByModel[modelId].outputTokens += toNonNegativeFinite(entry.output_tokens);
      usageByModel[modelId].cacheReadTokens += toNonNegativeFinite(entry.cache_read_tokens);
    }

    if (Array.isArray(entry.tool_calls)) {
      for (const tc of entry.tool_calls) {
        if (tc?.name === 'invoke_subagent' && tc.args) {
          pendingInvocations.push({
            typeName: stripJsonQuotes(tc.args.TypeName) || 'subagent',
            role: stripJsonQuotes(tc.args.Role) || 'Subagent',
            requestedModel: stripJsonQuotes(tc.args.Model) || 'inherit'
          });
        }
      }
    }

    const info = extractSubagentCreationInfo(entry.content);
    if (info) {
      const localPath = uriToLocalPath(info.logAbsoluteUri);
      const pathKey = normalizeComparablePath(localPath);
      const conversationId = typeof info.conversationId === 'string' ? info.conversationId : '';
      const isDuplicate =
        !pathKey ||
        seenChildKeys.has(pathKey) ||
        (conversationId && seenConversationIds.has(conversationId));

      if (!isDuplicate) {
        seenChildKeys.add(pathKey);
        if (conversationId) {
          seenConversationIds.add(conversationId);
        }
        const meta = pendingInvocations.shift() || {
          typeName: 'subagent',
          role: 'Subagent',
          requestedModel: 'inherit'
        };
        childSubagents.push({
          conversationId,
          logAbsoluteUri: info.logAbsoluteUri,
          localPath,
          ...meta
        });
      }
    }
  }

  return { usageByModel, childSubagents, stepCount };
}

function resolveModelPricing(modelId, pricingConfig) {
  const models = pricingConfig?.models || {};
  const fallbackRate = models.default || {
    inputPer1M: 0.3,
    outputPer1M: 2.5,
    cacheReadPer1M: 0.03,
    tier: 'inherit'
  };

  if (models[modelId]) return models[modelId];
  const lower = String(modelId || '').toLowerCase();
  if (lower.includes('flash_lite') || lower.includes('flash-lite')) {
    return models.flash_lite || fallbackRate;
  }
  if (lower.includes('flash')) return models.flash || fallbackRate;
  if (lower.includes('neon') || lower.includes('pro') || lower.includes('xhigh')) {
    return models.pro || fallbackRate;
  }
  return fallbackRate;
}

/**
 * Calculates USD & AUD token costs and cache efficiency metrics from aggregated usage.
 */
export function calculateTokenCosts(usageByModel = {}, pricingConfig = {}) {
  const rawExchange = Number(pricingConfig?.usdToAud);
  const usdToAud = Number.isFinite(rawExchange) && rawExchange > 0 ? rawExchange : 1.55;
  const byModel = {};

  let totalSteps = 0;
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCacheReadTokens = 0;
  let totalInputUsd = 0;
  let totalOutputUsd = 0;
  let totalCacheReadUsd = 0;
  let proSteps = 0;

  for (const [modelId, stats] of Object.entries(usageByModel || {})) {
    const rate = resolveModelPricing(modelId, pricingConfig);
    const steps = toNonNegativeFinite(stats?.steps);
    const inputTokens = toNonNegativeFinite(stats?.inputTokens);
    const outputTokens = toNonNegativeFinite(stats?.outputTokens);
    const cacheReadTokens = toNonNegativeFinite(stats?.cacheReadTokens);

    const inputUsd = (inputTokens / 1_000_000) * toNonNegativeFinite(rate.inputPer1M);
    const outputUsd = (outputTokens / 1_000_000) * toNonNegativeFinite(rate.outputPer1M);
    const cacheReadUsd = (cacheReadTokens / 1_000_000) * toNonNegativeFinite(rate.cacheReadPer1M);
    const modelTotalUsd = inputUsd + outputUsd + cacheReadUsd;

    byModel[modelId] = {
      label: rate.label || modelId,
      tier: rate.tier || 'inherit',
      steps,
      inputTokens,
      outputTokens,
      cacheReadTokens,
      inputUsd,
      outputUsd,
      cacheReadUsd,
      totalUsd: modelTotalUsd,
      totalAud: modelTotalUsd * usdToAud
    };

    totalSteps += steps;
    totalInputTokens += inputTokens;
    totalOutputTokens += outputTokens;
    totalCacheReadTokens += cacheReadTokens;
    totalInputUsd += inputUsd;
    totalOutputUsd += outputUsd;
    totalCacheReadUsd += cacheReadUsd;
    if (rate.tier === 'pro') {
      proSteps += steps;
    }
  }

  const totalUsd = totalInputUsd + totalOutputUsd + totalCacheReadUsd;
  const totalAud = totalUsd * usdToAud;
  const promptBase = totalInputTokens + totalCacheReadTokens;
  const cacheHitRatioPct = promptBase > 0 ? (totalCacheReadTokens / promptBase) * 100 : 0;
  const proSharePct = totalSteps > 0 ? (proSteps / totalSteps) * 100 : 0;

  return {
    byModel,
    totals: {
      steps: totalSteps,
      inputTokens: totalInputTokens,
      outputTokens: totalOutputTokens,
      cacheReadTokens: totalCacheReadTokens,
      totalTokens: totalInputTokens + totalOutputTokens + totalCacheReadTokens,
      inputUsd: totalInputUsd,
      outputUsd: totalOutputUsd,
      cacheReadUsd: totalCacheReadUsd,
      totalUsd,
      totalAud,
      cacheHitRatioPct,
      proSharePct
    }
  };
}

const RUNTIME_NETWORK_PATTERNS = [
  { name: 'fetch()', regex: /\bfetch\s*\(/ },
  { name: 'XMLHttpRequest', regex: /\bXMLHttpRequest\b/ },
  { name: 'axios', regex: /\baxios\b/ },
  { name: 'WebSocket', regex: /\bnew\s+WebSocket\s*\(/ },
  { name: 'EventSource', regex: /\bnew\s+EventSource\s*\(/ },
  { name: 'sendBeacon()', regex: /\bnavigator\.sendBeacon\s*\(/ }
];

const DYNAMIC_AXIOS_IMPORT_REGEX = /\b(?:import|require)\s*\(\s*['"][^'"]*\baxios\b[^'"]*['"]\s*\)/;

const QUOTE_ALLOWING_WORDS = new Set([
  'return',
  'throw',
  'case',
  'in',
  'of',
  'typeof',
  'void',
  'delete',
  'await',
  'yield',
  'else',
  'from'
]);

function canStartRegexLiteral(prevChar, prevWord) {
  if (!prevChar) return true;
  if ('=([,!?:;{+-*%~^&|'.includes(prevChar)) return true;
  return QUOTE_ALLOWING_WORDS.has(prevWord);
}

/**
 * Replaces comments and string/template literal interiors with spaces while
 * preserving exact line numbers and `${...}` template expression code.
 */
function stripCommentsAndStrings(source) {
  const out = [];
  const templateBraceStack = [];
  let state = 'code';
  let inRegexClass = false;
  let prevChar = '';
  let currentWord = '';
  let prevWord = '';

  const pushSpaceOrNewline = (ch) => {
    out.push(ch === '\n' ? '\n' : ' ');
  };

  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];

    if (state === 'line_comment') {
      if (ch === '\n') {
        state = 'code';
        out.push('\n');
      } else {
        out.push(' ');
      }
      continue;
    }

    if (state === 'block_comment') {
      if (ch === '*' && next === '/') {
        out.push(' ', ' ');
        i += 1;
        state = 'code';
      } else {
        pushSpaceOrNewline(ch);
      }
      continue;
    }

    if (state === 'single_quote' || state === 'double_quote') {
      const quoteChar = state === 'single_quote' ? "'" : '"';
      if (ch === '\\' && i + 1 < source.length) {
        if (next === '\r' && source[i + 2] === '\n') {
          out.push(' ', ' ', '\n');
          i += 2;
        } else {
          pushSpaceOrNewline(ch);
          pushSpaceOrNewline(next);
          i += 1;
        }
      } else if (ch === '\n') {
        // JS single/double quoted strings cannot span unescaped newlines;
        // reset so JSX text apostrophes never mask subsequent lines.
        out.push('\n');
        state = 'code';
        prevChar = '';
        prevWord = '';
      } else if (ch === quoteChar) {
        out.push(ch);
        state = 'code';
        prevChar = quoteChar;
        prevWord = '';
      } else {
        pushSpaceOrNewline(ch);
      }
      continue;
    }

    if (state === 'regex') {
      if (ch === '\\' && i + 1 < source.length) {
        pushSpaceOrNewline(ch);
        pushSpaceOrNewline(next);
        i += 1;
      } else if (ch === '[' && !inRegexClass) {
        inRegexClass = true;
        pushSpaceOrNewline(ch);
      } else if (ch === ']' && inRegexClass) {
        inRegexClass = false;
        pushSpaceOrNewline(ch);
      } else if (ch === '/' && !inRegexClass) {
        out.push('/');
        state = 'code';
        prevChar = '/';
        prevWord = '';
      } else if (ch === '\n') {
        out.push('\n');
        state = 'code';
        inRegexClass = false;
      } else {
        pushSpaceOrNewline(ch);
      }
      continue;
    }

    if (state === 'template') {
      if (ch === '\\' && i + 1 < source.length) {
        pushSpaceOrNewline(ch);
        pushSpaceOrNewline(next);
        i += 1;
      } else if (ch === '$' && next === '{') {
        out.push('$', '{');
        i += 1;
        templateBraceStack.push(1);
        state = 'code';
        prevChar = '{';
        prevWord = '';
      } else if (ch === '`') {
        out.push('`');
        state = 'code';
        prevChar = '`';
        prevWord = '';
      } else {
        pushSpaceOrNewline(ch);
      }
      continue;
    }

    // state === 'code'
    if (ch === '/' && next === '/') {
      out.push(' ', ' ');
      i += 1;
      state = 'line_comment';
      continue;
    }
    if (ch === '/' && next === '*') {
      out.push(' ', ' ');
      i += 1;
      state = 'block_comment';
      continue;
    }
    if (ch === "'") {
      // Ignore word-attached apostrophes (e.g. JSX text "Partner's") unless following a JS keyword.
      const attachedWord = currentWord && !QUOTE_ALLOWING_WORDS.has(currentWord);
      out.push(ch);
      if (!attachedWord) {
        state = 'single_quote';
      }
      currentWord = '';
      continue;
    }
    if (ch === '"') {
      out.push(ch);
      state = 'double_quote';
      currentWord = '';
      continue;
    }
    if (ch === '`') {
      out.push(ch);
      state = 'template';
      currentWord = '';
      continue;
    }
    if (ch === '/' && canStartRegexLiteral(prevChar, prevWord)) {
      out.push('/');
      state = 'regex';
      inRegexClass = false;
      currentWord = '';
      continue;
    }

    if (ch === '{' && templateBraceStack.length > 0) {
      templateBraceStack[templateBraceStack.length - 1] += 1;
    } else if (ch === '}' && templateBraceStack.length > 0) {
      templateBraceStack[templateBraceStack.length - 1] -= 1;
      if (templateBraceStack[templateBraceStack.length - 1] === 0) {
        templateBraceStack.pop();
        out.push('}');
        state = 'template';
        currentWord = '';
        continue;
      }
    }

    out.push(ch);
    if (/[A-Za-z0-9_$]/.test(ch)) {
      currentWord += ch;
      prevChar = ch;
    } else {
      if (currentWord) {
        prevWord = currentWord;
        currentWord = '';
      }
      if (!/\s/.test(ch)) {
        prevChar = ch;
        prevWord = '';
      }
    }
  }

  return out.join('');
}

/**
 * Scans source files ({ path, content }) for external runtime network or API calls.
 */
export function scanSourceForExternalApis(fileEntries = []) {
  const findings = [];

  for (const file of fileEntries) {
    const filePath = String(file?.path || '');
    if (!filePath || /\.(test|spec)\./i.test(filePath)) continue;

    const rawContent = String(file?.content || '');
    const rawLines = rawContent.split(/\r?\n/);
    const codeLines = stripCommentsAndStrings(rawContent).split(/\r?\n/);

    codeLines.forEach((codeLine, idx) => {
      const rawTrimmed = (rawLines[idx] || '').trim();
      const matchedTypes = new Set();

      for (const pattern of RUNTIME_NETWORK_PATTERNS) {
        if (pattern.regex.test(codeLine)) {
          matchedTypes.add(pattern.name);
        }
      }

      // Preserve detection of dynamic import('axios') / require('axios') after string stripping
      if (
        !matchedTypes.has('axios') &&
        DYNAMIC_AXIOS_IMPORT_REGEX.test(rawLines[idx] || '') &&
        /\b(?:import|require)\s*\(/.test(codeLine)
      ) {
        matchedTypes.add('axios');
      }

      for (const typeName of matchedTypes) {
        findings.push({
          file: filePath,
          line: idx + 1,
          type: typeName,
          snippet: rawTrimmed.slice(0, 120)
        });
      }
    });
  }

  return {
    externalCallCount: findings.length,
    findings
  };
}

/**
 * Generates concrete FinOps optimization recommendations for Agent 1 (Orchestrator).
 */
export function generateFinOpsRecommendations(report, pricingConfig = {}) {
  const recommendations = [];
  const guardrails = pricingConfig?.guardrails || {};
  const totals = report?.costSummary?.totals || {};
  const apiScan = report?.apiScan || { externalCallCount: 0 };

  if (apiScan.externalCallCount > 0) {
    recommendations.push(
      `Detected ${apiScan.externalCallCount} external runtime network call(s) in src/ — verify zero-backend privacy and API billing guardrails.`
    );
  } else {
    recommendations.push('Zero external runtime API calls detected in src/ — $0.00/mo runtime API spend maintained.');
  }

  if ((totals.totalUsd || 0) > (guardrails.warnSessionUsd ?? 5.0)) {
    recommendations.push(
      `Session LLM spend ($${totals.totalUsd.toFixed(2)} USD) exceeded $${(guardrails.warnSessionUsd ?? 5.0).toFixed(2)} guardrail — route routine lint/docs/smoke subagents to 'flash' or 'flash_lite'.`
    );
  }

  if ((totals.steps || 0) > 0 && (totals.cacheHitRatioPct || 0) < (guardrails.warnCacheHitBelowPct ?? 40)) {
    recommendations.push(
      `Prompt cache-hit ratio is ${totals.cacheHitRatioPct.toFixed(1)}% (<${guardrails.warnCacheHitBelowPct ?? 40}%) — keep prompts stable across turns and reuse active subagents via send_message.`
    );
  }

  if ((totals.proSharePct || 0) > (guardrails.warnProShareAbovePct ?? 70)) {
    recommendations.push(
      `High-tier ('pro') steps account for ${totals.proSharePct.toFixed(1)}% of session steps — keep Agent 4 on 'flash' and reserve 'pro' for high-risk math/security/architecture audits.`
    );
  }

  if (recommendations.length === 1) {
    recommendations.push('Model tier routing and cache efficiency are within FinOps guardrails.');
  }

  return recommendations;
}

function formatNumber(n) {
  return Math.round(Number(n) || 0).toLocaleString('en-US');
}

function sanitizeMarkdownCell(value) {
  return String(value ?? '')
    .replace(/[\r\n]+/g, ' ')
    .replace(/\|/g, '\\|')
    .trim();
}

/**
 * Formats a FinOps audit report into a Markdown ledger entry for docs/FINOPS_LEDGER.md.
 */
export function formatLedgerMarkdown(report) {
  const timestamp = String(report?.generatedAt || new Date().toISOString());
  const label = sanitizeMarkdownCell(report?.label || 'FinOps Session Audit');
  const totals = report?.costSummary?.totals || {};
  const byModel = report?.costSummary?.byModel || {};
  const agents = report?.agentBreakdown || [];
  const ci = report?.ciSummary || {};
  const apiScan = report?.apiScan || { externalCallCount: 0 };
  const recs = report?.recommendations || [];

  const lines = [
    `## [${timestamp.slice(0, 10)}] ${label}`,
    '',
    `- **Generated At**: \`${timestamp}\``,
    `- **Session Tokens**: ${formatNumber(totals.totalTokens)} total (${formatNumber(totals.inputTokens)} input / ${formatNumber(totals.outputTokens)} output / ${formatNumber(totals.cacheReadTokens)} cached · **${(totals.cacheHitRatioPct || 0).toFixed(1)}% cache hit**)`,
    `- **Estimated LLM Cost**: **$${(totals.totalUsd || 0).toFixed(4)} USD** (~$${(totals.totalAud || 0).toFixed(4)} AUD)`,
    `- **External Runtime APIs (\`src/\`)**: ${apiScan.externalCallCount} calls`,
    `- **CI / Hosting Posture**: ${ci.summaryText || 'Cloudflare Pages Free Tier (500 builds/mo) · GitHub Actions Public'}`,
    ''
  ];

  if (Object.keys(byModel).length > 0) {
    lines.push('### Cost by Model');
    lines.push('| Model | Tier | Steps | Input | Output | Cached | Est. Cost (USD) |');
    lines.push('| :--- | :--- | ---: | ---: | ---: | ---: | ---: |');
    for (const [modelId, m] of Object.entries(byModel)) {
      lines.push(
        `| \`${sanitizeMarkdownCell(modelId)}\` | ${sanitizeMarkdownCell(m.tier)} | ${m.steps} | ${formatNumber(m.inputTokens)} | ${formatNumber(m.outputTokens)} | ${formatNumber(m.cacheReadTokens)} | $${m.totalUsd.toFixed(4)} |`
      );
    }
    lines.push('');
  }

  if (agents.length > 0) {
    lines.push('### Breakdown by Agent');
    lines.push('| Agent / Role | Requested Tier | Steps | Est. Cost (USD) |');
    lines.push('| :--- | :--- | ---: | ---: |');
    for (const ag of agents) {
      lines.push(
        `| ${sanitizeMarkdownCell(ag.role)} | ${sanitizeMarkdownCell(ag.requestedModel)} | ${ag.steps} | $${(ag.totalUsd || 0).toFixed(4)} |`
      );
    }
    lines.push('');
  }

  if (recs.length > 0) {
    lines.push('### FinOps Recommendations');
    for (const r of recs) {
      lines.push(`- ${r}`);
    }
    lines.push('');
  }

  lines.push('---', '');
  return lines.join('\n');
}
