import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect, vi } from 'vitest';
import { verifyEdgeDeployment } from './smoke-check-edge.js';

const STRICT_HEADERS = {
  'strict-transport-security': 'max-age=31536000; includeSubDomains; preload',
  'x-frame-options': 'DENY',
  'x-content-type-options': 'nosniff',
  'content-security-policy':
    "default-src 'self'; script-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self';"
};

const VALID_ROOT_HTML =
  '<!DOCTYPE html><html><head><script type="module" crossorigin src="/assets/index-abc.js"></script></head><body><div id="root"></div></body></html>';

const VALID_MANIFEST = JSON.stringify({
  name: 'Project Tandem — Household Financial Clarity',
  icons: [{ src: '/icons/icon-192x192.png', sizes: '192x192', type: 'image/png' }]
});

const VALID_ASSETLINKS = JSON.stringify([
  {
    relation: ['delegate_permission/common.handle_all_urls'],
    target: {
      namespace: 'android_app',
      package_name: 'app.pages.project_tandem.twa',
      sha256_cert_fingerprints: [
        'BA:FC:E0:F6:94:B7:2D:93:E8:6B:81:43:80:7A:C4:74:3F:96:4C:5C:45:60:67:EB:AF:70:13:B3:B1:82:8A:62'
      ]
    }
  }
]);

const VALID_SW = "const CACHE_NAME = 'tandem-cache-1.3.1-mx88v0v0';\nself.addEventListener('fetch', () => {});";

function makeResponse({ status = 200, body = '', headers = {} }) {
  const headerObj = new Headers(headers);
  return {
    ok: status >= 200 && status < 300,
    status,
    headers: headerObj,
    async text() {
      return body;
    },
    async json() {
      return JSON.parse(body);
    }
  };
}

function createMockFetch(overrides = {}) {
  return vi.fn(async (url) => {
    const pathname = new URL(url).pathname;

    if (pathname === '/') {
      const cfg = { status: 200, body: VALID_ROOT_HTML, headers: STRICT_HEADERS, ...overrides.root };
      return makeResponse(cfg);
    }
    if (pathname === '/manifest.json') {
      const cfg = { status: 200, body: VALID_MANIFEST, ...overrides.manifest };
      return makeResponse(cfg);
    }
    if (pathname === '/.well-known/assetlinks.json') {
      const cfg = { status: 200, body: VALID_ASSETLINKS, ...overrides.assetlinks };
      return makeResponse(cfg);
    }
    if (pathname === '/sw.js') {
      const cfg = { status: 200, body: VALID_SW, ...overrides.sw };
      return makeResponse(cfg);
    }

    return makeResponse({ status: 404, body: 'Not Found' });
  });
}

describe('scripts/smoke-check-edge — Cloudflare Edge Deployment Verification', () => {
  it('passes happy path with strict CSP/HSTS/XFO/nosniff, valid manifest, assetlinks, and stamped sw.js', async () => {
    const mockFetch = createMockFetch();
    const result = await verifyEdgeDeployment('https://project-tandem.pages.dev///', mockFetch, {
      timeoutMs: 5000,
      retries: 0
    });

    expect(result.ok).toBe(true);
    expect(result.baseUrl).toBe('https://project-tandem.pages.dev');
    expect(result.failures).toEqual([]);
    expect(result.checks).toEqual([
      'GET / (200 + root + strict CSP & security headers)',
      'GET /manifest.json (valid PWA manifest)',
      'GET /.well-known/assetlinks.json (valid TWA package link)',
      'GET /sw.js (stamped cache hash)'
    ]);
    expect(mockFetch).toHaveBeenCalledTimes(4);
  });

  describe('security headers & HTML shell failure modes', () => {
    it('fails when script-src includes unsafe-inline or unsafe-eval or lacks self', async () => {
      const resInline = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          root: {
            headers: {
              ...STRICT_HEADERS,
              'content-security-policy': "default-src 'self'; script-src 'self' 'unsafe-inline';"
            }
          }
        })
      );
      expect(resInline.ok).toBe(false);
      expect(resInline.failures).toContain('GET / Content-Security-Policy allows unsafe script execution');

      const resNoSelf = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          root: {
            headers: {
              ...STRICT_HEADERS,
              'content-security-policy': "default-src 'none'; script-src https://cdn.example.com;"
            }
          }
        })
      );
      expect(resNoSelf.ok).toBe(false);
      expect(resNoSelf.failures).toContain("GET / Content-Security-Policy missing 'self' in script-src/default-src");

      const resDefaultFallbackUnsafe = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          root: {
            headers: {
              ...STRICT_HEADERS,
              'content-security-policy': "default-src 'self' 'unsafe-inline';"
            }
          }
        })
      );
      expect(resDefaultFallbackUnsafe.ok).toBe(false);
      expect(resDefaultFallbackUnsafe.failures).toContain(
        'GET / Content-Security-Policy allows unsafe script execution'
      );
    });

    it('fails on missing headers, wrong X-Frame-Options, or HSTS max-age=0', async () => {
      const resMissing = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          root: { headers: {} }
        })
      );
      expect(resMissing.ok).toBe(false);
      expect(resMissing.failures).toEqual(
        expect.arrayContaining([
          'GET / missing security header: x-frame-options',
          'GET / missing security header: x-content-type-options',
          'GET / missing security header: content-security-policy',
          'GET / missing security header: strict-transport-security'
        ])
      );

      const resWeak = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          root: {
            headers: {
              ...STRICT_HEADERS,
              'x-frame-options': 'SAMEORIGIN',
              'x-content-type-options': 'text/plain',
              'strict-transport-security': 'max-age=0'
            }
          }
        })
      );
      expect(resWeak.ok).toBe(false);
      expect(resWeak.failures).toContain('GET / expected X-Frame-Options: DENY, got "SAMEORIGIN"');
      expect(resWeak.failures).toContain('GET / expected X-Content-Type-Options: nosniff, got "text/plain"');
      expect(resWeak.failures).toContain('GET / invalid Strict-Transport-Security max-age: "max-age=0"');
    });

    it('fails when HTML contains inline <script> tag or omits #root mount container', async () => {
      const resInlineScript = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          root: {
            body: '<html><body><div id="root"></div><script>navigator.serviceWorker.register("/sw.js");</script></body></html>'
          }
        })
      );
      expect(resInlineScript.ok).toBe(false);
      expect(resInlineScript.failures).toContain('GET / contains disallowed inline <script> tag');

      const resNoRoot = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          root: { body: '<html><body><main></main></body></html>' }
        })
      );
      expect(resNoRoot.ok).toBe(false);
      expect(resNoRoot.failures).toContain('GET / missing <div id="root"> mount container');
    });
  });

  describe('service worker, assetlinks, and manifest failure modes', () => {
    it('fails when /sw.js still contains __BUILD_HASH__ or lacks tandem-cache hash', async () => {
      const resUnstamped = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          sw: { body: "const CACHE_NAME = 'tandem-cache-__BUILD_HASH__';" }
        })
      );
      expect(resUnstamped.ok).toBe(false);
      expect(resUnstamped.failures).toContain(
        'GET /sw.js is missing stamped tandem-cache-<hash> or still has __BUILD_HASH__'
      );

      const resMissingHash = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          sw: { body: "const CACHE_NAME = 'legacy-cache-v1';" }
        })
      );
      expect(resMissingHash.ok).toBe(false);
      expect(resMissingHash.failures).toContain(
        'GET /sw.js is missing stamped tandem-cache-<hash> or still has __BUILD_HASH__'
      );
    });

    it('fails when assetlinks.json is invalid JSON or lacks sha256_cert_fingerprints', async () => {
      const resInvalidJson = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          assetlinks: { body: '{not valid json' }
        })
      );
      expect(resInvalidJson.ok).toBe(false);
      expect(resInvalidJson.failures.some((f) => f.startsWith('GET /.well-known/assetlinks.json failed:'))).toBe(true);

      const resMissingFingerprints = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          assetlinks: {
            body: JSON.stringify([
              {
                relation: ['delegate_permission/common.handle_all_urls'],
                target: {
                  namespace: 'android_app',
                  package_name: 'app.pages.project_tandem.twa',
                  sha256_cert_fingerprints: []
                }
              }
            ])
          }
        })
      );
      expect(resMissingFingerprints.ok).toBe(false);
      expect(resMissingFingerprints.failures).toContain(
        'GET /.well-known/assetlinks.json missing valid app.pages.project_tandem.twa entry'
      );
    });

    it('fails when manifest.json misses icons or returns HTTP error', async () => {
      const resBadManifest = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          manifest: { body: JSON.stringify({ name: 'Project Tandem', icons: [] }) }
        })
      );
      expect(resBadManifest.ok).toBe(false);
      expect(resBadManifest.failures).toContain('GET /manifest.json missing name or icons');

      const resMissingEndpoints = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({
          sw: { status: 404, body: 'Not Found' },
          assetlinks: { status: 404, body: 'Not Found' }
        })
      );
      expect(resMissingEndpoints.ok).toBe(false);
      expect(resMissingEndpoints.failures).toContain('GET /sw.js returned HTTP 404');
      expect(resMissingEndpoints.failures).toContain('GET /.well-known/assetlinks.json returned HTTP 404');
    });

    it('validates repository public/.well-known/assetlinks.json against Digital Asset Links format and verifyEdgeDeployment', async () => {
      const publicAssetLinksPath = path.resolve(process.cwd(), 'public', '.well-known', 'assetlinks.json');
      const raw = fs.readFileSync(publicAssetLinksPath, 'utf8');
      const parsed = JSON.parse(raw);

      expect(Array.isArray(parsed)).toBe(true);
      expect(parsed.length).toBeGreaterThanOrEqual(2);

      const sha256Pattern = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
      const packageNames = parsed.map((entry) => entry?.target?.package_name);
      expect(packageNames).toContain('app.pages.project_tandem.twa');
      expect(packageNames).toContain('dev.pages.project_tandem.twa');

      for (const entry of parsed) {
        expect(entry.relation).toContain('delegate_permission/common.handle_all_urls');
        expect(entry.target?.namespace).toBe('android_app');
        expect(Array.isArray(entry.target?.sha256_cert_fingerprints)).toBe(true);
        expect(entry.target.sha256_cert_fingerprints.length).toBeGreaterThan(0);

        for (const fp of entry.target.sha256_cert_fingerprints) {
          expect(fp).toMatch(sha256Pattern);
        }
        expect(new Set(entry.target.sha256_cert_fingerprints).size).toBe(
          entry.target.sha256_cert_fingerprints.length
        );
      }

      const res = await verifyEdgeDeployment(
        'https://project-tandem.pages.dev',
        createMockFetch({ assetlinks: { body: raw } })
      );
      expect(res.ok).toBe(true);
      expect(res.checks).toContain('GET /.well-known/assetlinks.json (valid TWA package link)');
    });
  });

  describe('URL validation, AbortController timeouts, and retry logic', () => {
    it('rejects malformed, empty, and non-HTTP(S) URLs without calling fetch', async () => {
      const mockFetch = createMockFetch();

      for (const badUrl of ['', '   ', 'not-a-url', 'ftp://project-tandem.pages.dev', null]) {
        const res = await verifyEdgeDeployment(badUrl, mockFetch);
        expect(res.ok).toBe(false);
        expect(res.checks).toEqual([]);
        expect(res.failures.length).toBe(1);
      }

      expect(mockFetch).not.toHaveBeenCalled();
    });

    it('aborts hung requests via AbortController and reports timeout failure', async () => {
      const hangingFetch = vi.fn((_url, init) => {
        return new Promise((_resolve, reject) => {
          init?.signal?.addEventListener('abort', () => {
            reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
          });
        });
      });

      const res = await verifyEdgeDeployment('https://project-tandem.pages.dev', hangingFetch, {
        timeoutMs: 25,
        retries: 0
      });

      expect(res.ok).toBe(false);
      expect(res.failures).toEqual(['GET / request failed: request timed out after 25ms']);
      expect(hangingFetch).toHaveBeenCalledTimes(1);

      const subResourceTimeoutFetch = vi.fn((url, init) => {
        const pathname = new URL(url).pathname;
        if (pathname === '/sw.js') {
          return new Promise((_resolve, reject) => {
            init?.signal?.addEventListener('abort', () => {
              reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
            });
          });
        }
        if (pathname === '/') {
          return Promise.resolve(makeResponse({ status: 200, body: VALID_ROOT_HTML, headers: STRICT_HEADERS }));
        }
        if (pathname === '/manifest.json') {
          return Promise.resolve(makeResponse({ status: 200, body: VALID_MANIFEST }));
        }
        return Promise.resolve(makeResponse({ status: 200, body: VALID_ASSETLINKS }));
      });

      const subRes = await verifyEdgeDeployment('https://project-tandem.pages.dev', subResourceTimeoutFetch, {
        timeoutMs: 25,
        retries: 0
      });
      expect(subRes.ok).toBe(false);
      expect(subRes.failures).toContain('GET /sw.js failed: request timed out after 25ms');
    });

    it('retries transient failures up to retries limit with retryDelayMs: 0', async () => {
      let rootAttempts = 0;
      const flakyFetch = vi.fn(async (url) => {
        const pathname = new URL(url).pathname;
        if (pathname === '/') {
          rootAttempts += 1;
          if (rootAttempts < 3) {
            throw new Error('ECONNRESET');
          }
          return makeResponse({ status: 200, body: VALID_ROOT_HTML, headers: STRICT_HEADERS });
        }
        if (pathname === '/manifest.json') {
          return makeResponse({ status: 200, body: VALID_MANIFEST });
        }
        if (pathname === '/.well-known/assetlinks.json') {
          return makeResponse({ status: 200, body: VALID_ASSETLINKS });
        }
        if (pathname === '/sw.js') {
          return makeResponse({ status: 200, body: VALID_SW });
        }
        return makeResponse({ status: 404 });
      });

      const recovered = await verifyEdgeDeployment('https://project-tandem.pages.dev', flakyFetch, {
        retries: 2,
        retryDelayMs: 0
      });
      expect(recovered.ok).toBe(true);
      expect(rootAttempts).toBe(3);

      // Exhausted retries case: always fails root -> 1 initial + 2 retries = 3 calls
      const alwaysFailFetch = vi.fn(async () => makeResponse({ status: 503, body: 'Unavailable' }));
      const failed = await verifyEdgeDeployment('https://project-tandem.pages.dev', alwaysFailFetch, {
        retries: 2,
        retryDelayMs: 0
      });
      expect(failed.ok).toBe(false);
      expect(failed.failures).toContain('GET / returned HTTP 503');
      // 3 attempts * 4 endpoint fetches per attempt (root returned 503 so it still probes manifest, assetlinks, sw)
      expect(alwaysFailFetch).toHaveBeenCalledTimes(12);
    });
  });
});
