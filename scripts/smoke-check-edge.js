import path from 'node:path';
import { pathToFileURL } from 'node:url';

const REQUIRED_SECURITY_HEADERS = [
  'x-frame-options',
  'x-content-type-options',
  'content-security-policy',
  'strict-transport-security'
];

const DEFAULT_TIMEOUT_MS = 15000;
const DEFAULT_RETRY_DELAY_MS = 2000;

function normalizeBaseUrl(baseUrl) {
  const raw = String(baseUrl ?? '').trim();
  if (!raw) {
    return { ok: false, error: 'Missing target URL (expected https:// or http:// URL)' };
  }

  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return { ok: false, error: `Invalid target URL: ${raw}` };
  }

  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    return {
      ok: false,
      error: `Unsupported URL protocol "${parsed.protocol}" (expected https: or http:)`
    };
  }

  const normalizedPath = parsed.pathname.replace(/\/+$/, '');
  return {
    ok: true,
    normalizedBase: `${parsed.origin}${normalizedPath}`
  };
}

function parseCspDirectives(cspValue) {
  const directives = new Map();
  for (const rawPart of String(cspValue || '').split(';')) {
    const part = rawPart.trim();
    if (!part) continue;
    const tokens = part.split(/\s+/);
    const name = tokens[0].toLowerCase();
    directives.set(name, tokens.slice(1).map((t) => t.toLowerCase()));
  }
  return directives;
}

function validateSecurityHeaders(headers, failures) {
  for (const headerName of REQUIRED_SECURITY_HEADERS) {
    if (!headers?.get(headerName)) {
      failures.push(`GET / missing security header: ${headerName}`);
    }
  }

  const xfo = headers?.get('x-frame-options');
  if (xfo && xfo.trim().toUpperCase() !== 'DENY') {
    failures.push(`GET / expected X-Frame-Options: DENY, got "${xfo}"`);
  }

  const xcto = headers?.get('x-content-type-options');
  if (xcto && xcto.trim().toLowerCase() !== 'nosniff') {
    failures.push(`GET / expected X-Content-Type-Options: nosniff, got "${xcto}"`);
  }

  const hsts = headers?.get('strict-transport-security');
  if (hsts) {
    const match = hsts.match(/\bmax-age=(\d+)/i);
    if (!match || Number(match[1]) <= 0) {
      failures.push(`GET / invalid Strict-Transport-Security max-age: "${hsts}"`);
    }
  }

  const csp = headers?.get('content-security-policy');
  if (csp) {
    const directives = parseCspDirectives(csp);
    const scriptTokens = directives.get('script-src') || directives.get('default-src') || [];
    if (scriptTokens.includes("'unsafe-inline'") || scriptTokens.includes("'unsafe-eval'")) {
      failures.push('GET / Content-Security-Policy allows unsafe script execution');
    }
    if (!scriptTokens.includes("'self'")) {
      failures.push("GET / Content-Security-Policy missing 'self' in script-src/default-src");
    }
  }
}

async function fetchWithTimeout(fetchImpl, url, timeoutMs) {
  const useTimeout = Number.isFinite(timeoutMs) && timeoutMs > 0 && typeof AbortController !== 'undefined';
  if (!useTimeout) {
    return fetchImpl(url);
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetchImpl(url, { signal: controller.signal });
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error(`request timed out after ${timeoutMs}ms`);
    }
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

async function runSingleEdgeVerification(normalizedBase, fetchImpl, timeoutMs) {
  const failures = [];
  const checks = [];

  // 1. Root HTML & security headers
  let rootRes;
  try {
    rootRes = await fetchWithTimeout(fetchImpl, `${normalizedBase}/`, timeoutMs);
  } catch (err) {
    failures.push(`GET / request failed: ${err?.message || String(err)}`);
    return { ok: false, baseUrl: normalizedBase, checks, failures };
  }

  if (!rootRes.ok) {
    failures.push(`GET / returned HTTP ${rootRes.status}`);
  } else {
    const html = await rootRes.text();
    if (!html.includes('<div id="root">')) {
      failures.push('GET / missing <div id="root"> mount container');
    }
    if (/<script\b(?![^>]*\bsrc\s*=)[^>]*>/i.test(html)) {
      failures.push('GET / contains disallowed inline <script> tag');
    }
    validateSecurityHeaders(rootRes.headers, failures);
    if (failures.length === 0) {
      checks.push('GET / (200 + root + strict CSP & security headers)');
    }
  }

  // 2. PWA Manifest
  try {
    const manifestRes = await fetchWithTimeout(fetchImpl, `${normalizedBase}/manifest.json`, timeoutMs);
    if (!manifestRes.ok) {
      failures.push(`GET /manifest.json returned HTTP ${manifestRes.status}`);
    } else {
      const manifest = await manifestRes.json();
      if (!manifest?.name || !Array.isArray(manifest.icons) || manifest.icons.length === 0) {
        failures.push('GET /manifest.json missing name or icons');
      } else {
        checks.push('GET /manifest.json (valid PWA manifest)');
      }
    }
  } catch (err) {
    failures.push(`GET /manifest.json failed: ${err?.message || String(err)}`);
  }

  // 3. Android TWA Digital Asset Links
  try {
    const assetLinksRes = await fetchWithTimeout(
      fetchImpl,
      `${normalizedBase}/.well-known/assetlinks.json`,
      timeoutMs
    );
    if (!assetLinksRes.ok) {
      failures.push(`GET /.well-known/assetlinks.json returned HTTP ${assetLinksRes.status}`);
    } else {
      const parsed = JSON.parse(await assetLinksRes.text());
      const hasValidTwaEntry =
        Array.isArray(parsed) &&
        parsed.some(
          (item) =>
            item?.target?.package_name === 'app.pages.project_tandem.twa' &&
            Array.isArray(item?.target?.sha256_cert_fingerprints) &&
            item.target.sha256_cert_fingerprints.length > 0
        );
      if (!hasValidTwaEntry) {
        failures.push('GET /.well-known/assetlinks.json missing valid app.pages.project_tandem.twa entry');
      } else {
        checks.push('GET /.well-known/assetlinks.json (valid TWA package link)');
      }
    }
  } catch (err) {
    failures.push(`GET /.well-known/assetlinks.json failed: ${err?.message || String(err)}`);
  }

  // 4. Stamped Service Worker
  try {
    const swRes = await fetchWithTimeout(fetchImpl, `${normalizedBase}/sw.js`, timeoutMs);
    if (!swRes.ok) {
      failures.push(`GET /sw.js returned HTTP ${swRes.status}`);
    } else {
      const swText = await swRes.text();
      if (!/tandem-cache-[a-z0-9._-]+/i.test(swText) || swText.includes('__BUILD_HASH__')) {
        failures.push('GET /sw.js is missing stamped tandem-cache-<hash> or still has __BUILD_HASH__');
      } else {
        checks.push('GET /sw.js (stamped cache hash)');
      }
    }
  } catch (err) {
    failures.push(`GET /sw.js failed: ${err?.message || String(err)}`);
  }

  return {
    ok: failures.length === 0,
    baseUrl: normalizedBase,
    checks,
    failures
  };
}

/**
 * Verifies a deployed Cloudflare Pages edge URL for HTML shell, security headers,
 * PWA manifest, Android assetlinks, and stamped Service Worker.
 */
export async function verifyEdgeDeployment(
  baseUrl = 'https://project-tandem.pages.dev',
  fetchImpl = fetch,
  options = {}
) {
  const urlCheck = normalizeBaseUrl(baseUrl);
  if (!urlCheck.ok) {
    return {
      ok: false,
      baseUrl: String(baseUrl ?? ''),
      checks: [],
      failures: [urlCheck.error]
    };
  }

  const timeoutMs = options?.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const retries = Math.max(0, Math.floor(Number(options?.retries) || 0));
  const retryDelayMs = Math.max(0, Number(options?.retryDelayMs ?? DEFAULT_RETRY_DELAY_MS) || 0);

  let result = await runSingleEdgeVerification(urlCheck.normalizedBase, fetchImpl, timeoutMs);
  for (let attempt = 1; !result.ok && attempt <= retries; attempt++) {
    if (retryDelayMs > 0) {
      await new Promise((resolve) => setTimeout(resolve, retryDelayMs));
    }
    result = await runSingleEdgeVerification(urlCheck.normalizedBase, fetchImpl, timeoutMs);
  }

  return result;
}

function parseCliArgs(argv) {
  const args = {
    url: 'https://project-tandem.pages.dev',
    timeoutMs: DEFAULT_TIMEOUT_MS,
    retries: 0,
    help: false
  };

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (token === '--help' || token === '-h') {
      args.help = true;
    } else if (token === '--url') {
      const value = argv[i + 1];
      if (!value || value.startsWith('--')) {
        throw new Error('Missing value for --url');
      }
      args.url = value;
      i += 1;
    } else if (token.startsWith('--url=')) {
      const value = token.slice('--url='.length);
      if (!value) {
        throw new Error('Missing value for --url=');
      }
      args.url = value;
    } else if (token === '--timeout') {
      const raw = argv[i + 1];
      const parsed = Number(raw);
      if (!raw || !Number.isFinite(parsed) || parsed <= 0) {
        throw new Error(`Invalid --timeout value: ${raw ?? '(missing)'}`);
      }
      args.timeoutMs = parsed;
      i += 1;
    } else if (token.startsWith('--timeout=')) {
      const raw = token.slice('--timeout='.length);
      const parsed = Number(raw);
      if (!raw || !Number.isFinite(parsed) || parsed <= 0) {
        throw new Error(`Invalid --timeout= value: ${raw || '(missing)'}`);
      }
      args.timeoutMs = parsed;
    } else if (token === '--retries') {
      const raw = argv[i + 1];
      const parsed = Number(raw);
      if (!raw || !Number.isInteger(parsed) || parsed < 0) {
        throw new Error(`Invalid --retries value: ${raw ?? '(missing)'}`);
      }
      args.retries = parsed;
      i += 1;
    } else if (token.startsWith('--retries=')) {
      const raw = token.slice('--retries='.length);
      const parsed = Number(raw);
      if (!raw || !Number.isInteger(parsed) || parsed < 0) {
        throw new Error(`Invalid --retries= value: ${raw || '(missing)'}`);
      }
      args.retries = parsed;
    } else {
      throw new Error(`Unknown CLI option: ${token}`);
    }
  }

  return args;
}

const isMainModule =
  Boolean(process.argv[1]) &&
  import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;

if (isMainModule) {
  let cliArgs;
  try {
    cliArgs = parseCliArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`CLI error: ${err.message}`);
    process.exit(1);
  }

  if (cliArgs.help) {
    console.log('Usage: node scripts/smoke-check-edge.js [--url <url>] [--timeout <ms>] [--retries <n>]');
    process.exit(0);
  }

  try {
    const result = await verifyEdgeDeployment(cliArgs.url, fetch, {
      timeoutMs: cliArgs.timeoutMs,
      retries: cliArgs.retries
    });
    console.log(`Edge smoke check for ${result.baseUrl}:`);
    for (const check of result.checks) {
      console.log(`  PASS: ${check}`);
    }
    if (!result.ok) {
      for (const failure of result.failures) {
        console.error(`  FAIL: ${failure}`);
      }
      process.exit(1);
    }
    console.log('All edge deployment smoke checks passed.');
  } catch (err) {
    console.error(`Edge smoke check errored for ${cliArgs.url}:`, err?.message || err);
    process.exit(1);
  }
}
