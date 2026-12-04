import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  uriToLocalPath,
  parseTranscriptJsonl,
  calculateTokenCosts,
  scanSourceForExternalApis,
  generateFinOpsRecommendations,
  formatLedgerMarkdown
} from './finops-core.js';

const PRICING_CONFIG = JSON.parse(
  fs.readFileSync(path.resolve(process.cwd(), '.agents', 'finops', 'pricing.json'), 'utf8')
);

describe('scripts/finops-core — Agent 4 FinOps Telemetry & Privacy Guardrails', () => {
  describe('uriToLocalPath', () => {
    it('converts Windows file:// URIs and decodes percent-encoded segments', () => {
      expect(uriToLocalPath('file:///C:/Users/Ibram%20Test/transcript.jsonl')).toBe(
        'C:/Users/Ibram Test/transcript.jsonl'
      );
      expect(uriToLocalPath('file:///var/log/antigravity/transcript.jsonl')).toBe(
        '/var/log/antigravity/transcript.jsonl'
      );
    });

    it('passes through non-file URIs and safely handles empty or invalid inputs', () => {
      expect(uriToLocalPath('C:/direct/path/transcript.jsonl')).toBe('C:/direct/path/transcript.jsonl');
      expect(uriToLocalPath('')).toBe('');
      expect(uriToLocalPath(null)).toBe('');
      expect(uriToLocalPath(undefined)).toBe('');
      expect(uriToLocalPath('file://[invalid')).toBe('[invalid');
    });
  });

  describe('parseTranscriptJsonl', () => {
    it('aggregates multi-model tokens and pairs invoke_subagent metadata in FIFO order', () => {
      const jsonl = [
        JSON.stringify({
          model: 'gemini-4-hydrogen-high',
          input_tokens: 1200,
          output_tokens: 350,
          cache_read_tokens: 800,
          tool_calls: [
            {
              name: 'invoke_subagent',
              args: {
                TypeName: '"agent-2-reviewer"',
                Role: '"Independent Reviewer"',
                Model: '"pro"'
              }
            }
          ]
        }),
        JSON.stringify({
          content:
            'Created At: 2026-12-04T00:00:00Z\n' +
            'Completed At: 2026-12-04T00:00:01Z\n' +
            'Created the following subagent: {"conversationId":"conv-2","logAbsoluteUri":"file:///C:/Users/Dev/conv-2/transcript.jsonl"} extra trailing text'
        }),
        JSON.stringify({
          model: 'gemini-4-hydrogen-tiered-xhigh',
          input_tokens: 4000,
          output_tokens: 900,
          cache_read_tokens: 6000,
          tool_calls: [
            {
              name: 'invoke_subagent',
              args: {
                TypeName: 'agent-4-finops',
                Role: 'FinOps Auditor',
                Model: 'flash'
              }
            }
          ]
        }),
        JSON.stringify({
          model: 'gemini-4-hydrogen-high',
          input_tokens: 800,
          output_tokens: 150,
          cache_read_tokens: 200
        }),
        JSON.stringify({
          content: '{"conversationId":"conv-4","logAbsoluteUri":"file:///C:/Users/Dev/conv-4/transcript.jsonl"}'
        })
      ].join('\n');

      const parsed = parseTranscriptJsonl(jsonl);

      expect(parsed.stepCount).toBe(3);
      expect(parsed.usageByModel).toEqual({
        'gemini-4-hydrogen-high': {
          steps: 2,
          inputTokens: 2000,
          outputTokens: 500,
          cacheReadTokens: 1000
        },
        'gemini-4-hydrogen-tiered-xhigh': {
          steps: 1,
          inputTokens: 4000,
          outputTokens: 900,
          cacheReadTokens: 6000
        }
      });

      expect(parsed.childSubagents).toEqual([
        {
          conversationId: 'conv-2',
          logAbsoluteUri: 'file:///C:/Users/Dev/conv-2/transcript.jsonl',
          localPath: 'C:/Users/Dev/conv-2/transcript.jsonl',
          typeName: 'agent-2-reviewer',
          role: 'Independent Reviewer',
          requestedModel: 'pro'
        },
        {
          conversationId: 'conv-4',
          logAbsoluteUri: 'file:///C:/Users/Dev/conv-4/transcript.jsonl',
          localPath: 'C:/Users/Dev/conv-4/transcript.jsonl',
          typeName: 'agent-4-finops',
          role: 'FinOps Auditor',
          requestedModel: 'flash'
        }
      ]);
    });

    it('ignores Command output and Showing lines false positives containing logAbsoluteUri', () => {
      const jsonl = [
        JSON.stringify({
          content:
            'Command exited with code 0.\n\nCommand output:\n' +
            'Created the following subagent: {"conversationId":"fake-1","logAbsoluteUri":"file:///C:/fake-1.jsonl"}'
        }),
        JSON.stringify({
          content:
            'Created At: 2026-12-04T00:00:00Z\n' +
            'Showing lines 1-20 of 50\n' +
            '1: {"conversationId":"fake-2","logAbsoluteUri":"file:///C:/fake-2.jsonl"}'
        }),
        JSON.stringify({
          content: 'Created the following subagent: {malformed-json "logAbsoluteUri":"file:///C:/fake-3.jsonl"}'
        }),
        JSON.stringify({
          content: 'Created the following subagent: {"conversationId":"no-uri","note":"mentions logAbsoluteUri"}'
        })
      ].join('\n');

      const parsed = parseTranscriptJsonl(jsonl);
      expect(parsed.childSubagents).toEqual([]);
      expect(parsed.stepCount).toBe(0);
    });

    it('deduplicates Windows paths case-insensitively and by conversationId without consuming pending invocations', () => {
      const jsonl = [
        JSON.stringify({
          model: 'gemini-4-hydrogen-high',
          input_tokens: 100,
          output_tokens: 50,
          tool_calls: [
            {
              name: 'invoke_subagent',
              args: { TypeName: 'agent-2-reviewer', Role: 'Reviewer', Model: 'pro' }
            },
            {
              name: 'invoke_subagent',
              args: { TypeName: 'agent-3-tester', Role: 'Tester', Model: 'pro' }
            }
          ]
        }),
        JSON.stringify({
          content:
            'Created the following subagent: {"conversationId":"cid-1","logAbsoluteUri":"file:///C:/Users/User%20One/sub-a.jsonl"}'
        }),
        // Duplicate via lowercase Windows drive & decoded space
        JSON.stringify({
          content:
            'Created the following subagent: {"conversationId":"cid-1-alt","logAbsoluteUri":"file:///c:/users/user one/sub-a.jsonl"}'
        }),
        // Duplicate via matching conversationId on a different URI
        JSON.stringify({
          content:
            'Created the following subagent: {"conversationId":"cid-1","logAbsoluteUri":"file:///C:/Users/User%20One/sub-a-copy.jsonl"}'
        }),
        // Second distinct child should still pair with agent-3-tester
        JSON.stringify({
          content:
            'Created the following subagent: {"conversationId":"cid-2","logAbsoluteUri":"file:///C:/Users/User%20One/sub-b.jsonl"}'
        })
      ].join('\n');

      const parsed = parseTranscriptJsonl(jsonl);
      expect(parsed.childSubagents).toHaveLength(2);
      expect(parsed.childSubagents[0].typeName).toBe('agent-2-reviewer');
      expect(parsed.childSubagents[1].typeName).toBe('agent-3-tester');
      expect(parsed.childSubagents[1].conversationId).toBe('cid-2');
    });

    it('skips malformed JSONL lines, handles empty inputs, and clamps negative or non-finite tokens', () => {
      const jsonl = [
        '',
        '   ',
        '{broken json line',
        'null',
        '12345',
        '"just a string"',
        JSON.stringify({ input_tokens: 999 }), // no model field
        JSON.stringify({
          model: 'flash',
          input_tokens: -250,
          output_tokens: 'NaN',
          cache_read_tokens: null
        }),
        JSON.stringify({
          model: 'flash',
          input_tokens: 500,
          output_tokens: -10,
          cache_read_tokens: 'bad'
        })
      ].join('\n');

      const parsed = parseTranscriptJsonl(jsonl);
      expect(parsed.stepCount).toBe(2);
      expect(parsed.usageByModel.flash).toEqual({
        steps: 2,
        inputTokens: 500,
        outputTokens: 0,
        cacheReadTokens: 0
      });

      expect(parseTranscriptJsonl('')).toEqual({ usageByModel: {}, childSubagents: [], stepCount: 0 });
      expect(parseTranscriptJsonl(null)).toEqual({ usageByModel: {}, childSubagents: [], stepCount: 0 });
    });
  });

  describe('calculateTokenCosts', () => {
    it('falls back safely when pricingConfig is empty', () => {
      const result = calculateTokenCosts(
        {
          'unknown-model': {
            steps: 2,
            inputTokens: 1_000_000,
            outputTokens: 1_000_000,
            cacheReadTokens: 1_000_000
          }
        },
        {}
      );

      expect(result.byModel['unknown-model'].tier).toBe('inherit');
      expect(result.totals.inputUsd).toBeCloseTo(0.3, 6);
      expect(result.totals.outputUsd).toBeCloseTo(2.5, 6);
      expect(result.totals.cacheReadUsd).toBeCloseTo(0.03, 6);
      expect(result.totals.totalUsd).toBeCloseTo(2.83, 6);
      expect(result.totals.totalAud).toBeCloseTo(2.83 * 1.55, 6);
      expect(result.totals.cacheHitRatioPct).toBeCloseTo(50, 6);
      expect(result.totals.proSharePct).toBe(0);
    });

    it('attributes gemini-4-hydrogen-tiered-xhigh to pro tier and computes AUD, cacheHitRatioPct, and proSharePct', () => {
      const result = calculateTokenCosts(
        {
          'gemini-4-hydrogen-tiered-xhigh': {
            steps: 3,
            inputTokens: 200_000,
            outputTokens: 50_000,
            cacheReadTokens: 800_000
          },
          'gemini-4-flash': {
            steps: 1,
            inputTokens: 100_000,
            outputTokens: 20_000,
            cacheReadTokens: 300_000
          }
        },
        PRICING_CONFIG
      );

      const xhigh = result.byModel['gemini-4-hydrogen-tiered-xhigh'];
      expect(xhigh.tier).toBe('pro');
      expect(xhigh.inputUsd).toBeCloseTo(0.25, 6); // 0.2M * 1.25
      expect(xhigh.outputUsd).toBeCloseTo(0.5, 6); // 0.05M * 10.0
      expect(xhigh.cacheReadUsd).toBeCloseTo(0.1, 6); // 0.8M * 0.125
      expect(xhigh.totalUsd).toBeCloseTo(0.85, 6);
      expect(xhigh.totalAud).toBeCloseTo(0.85 * 1.55, 6);

      const flash = result.byModel['gemini-4-flash'];
      expect(flash.tier).toBe('flash');
      expect(flash.totalUsd).toBeCloseTo(0.015 + 0.012 + 0.0045, 6);

      expect(result.totals.steps).toBe(4);
      expect(result.totals.proSharePct).toBeCloseTo(75, 6);
      // cacheRead = 1,100,000; input = 300,000 -> 1,100,000 / 1,400,000 * 100
      expect(result.totals.cacheHitRatioPct).toBeCloseTo((1_100_000 / 1_400_000) * 100, 6);

      // Heuristic matching for flash-lite, neon, and unknown xhigh variants
      const heuristic = calculateTokenCosts(
        {
          'custom-flash-lite-1': { steps: 1, inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0 },
          'custom-neon-experimental': { steps: 1, inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0 },
          'custom-xhigh-model': { steps: 1, inputTokens: 1_000_000, outputTokens: 0, cacheReadTokens: 0 }
        },
        PRICING_CONFIG
      );
      expect(heuristic.byModel['custom-flash-lite-1'].tier).toBe('flash_lite');
      expect(heuristic.byModel['custom-flash-lite-1'].totalUsd).toBeCloseTo(0.075, 6);
      expect(heuristic.byModel['custom-neon-experimental'].tier).toBe('pro');
      expect(heuristic.byModel['custom-xhigh-model'].tier).toBe('pro');
      expect(heuristic.totals.proSharePct).toBeCloseTo((2 / 3) * 100, 6);
    });

    it('guards against NaN, Infinity, negative numbers, and zero-step division', () => {
      const result = calculateTokenCosts(
        {
          'gemini-4-neon-high': {
            steps: -5,
            inputTokens: Number.NaN,
            outputTokens: Number.POSITIVE_INFINITY,
            cacheReadTokens: -1000
          }
        },
        {
          usdToAud: -2,
          models: {
            'gemini-4-neon-high': {
              tier: 'pro',
              inputPer1M: Number.NaN,
              outputPer1M: -10,
              cacheReadPer1M: 0.125
            }
          }
        }
      );

      expect(result.totals.steps).toBe(0);
      expect(result.totals.totalTokens).toBe(0);
      expect(result.totals.totalUsd).toBe(0);
      expect(result.totals.totalAud).toBe(0);
      expect(result.totals.cacheHitRatioPct).toBe(0);
      expect(result.totals.proSharePct).toBe(0);
    });
  });

  describe('scanSourceForExternalApis', () => {
    it('ignores comments, string literals, regexes with quotes, and test/spec files', () => {
      const scan = scanSourceForExternalApis([
        {
          path: 'src/components/Example.test.js',
          content: "fetch('https://ignored-in-test.example.com');"
        },
        {
          path: 'src/utils/Example.spec.jsx',
          content: "new WebSocket('wss://ignored-in-spec.example.com');"
        },
        {
          path: 'src/utils/safeHelpers.js',
          content: [
            "// fetch('https://line-comment.example.com')",
            '/*',
            " * new WebSocket('wss://block-comment.example.com')",
            " * import('axios')",
            ' */',
            "const msgSingle = 'fetch(\"https://single-quote.example.com\")';",
            'const msgDouble = "new XMLHttpRequest() and navigator.sendBeacon(\'/x\')";',
            'const msgTemplate = `axios.post("/api")`;',
            'const quoteRegex = /[\'"]axios[\'"]/;',
            "const singleQuoteRegex = /'fetch\\('/;",
            "const escapedSlashRegex = /path\\/new WebSocket\\(/;",
            'export const cleanValue = 42;'
          ].join('\n')
        }
      ]);

      expect(scan.externalCallCount).toBe(0);
      expect(scan.findings).toEqual([]);
    });

    it('detects fetch(), new WebSocket(), dynamic import(axios), template ${fetch(...)}, and calls after JSX apostrophes / </div>', () => {
      const scan = scanSourceForExternalApis([
        {
          path: 'src/components/NetworkLeak.jsx',
          content: [
            "import axios from 'axios';",
            'export function NetworkLeak() {',
            '  const a = <div>Partner\'s income</div>;',
            "  fetch('https://leak-after-apostrophe.example.com');",
            '  const b = `prefix-${fetch("https://template-leak.example.com")}`;',
            '  const nested = `nested-${ { fn: fetch("https://nested-template.example.com") }.fn }`;',
            "  const ws = new WebSocket('wss://ws-leak.example.com');",
            "  const es = new EventSource('/sse');",
            '  const xhr = new XMLHttpRequest();',
            "  const loadAxios = () => import('axios');",
            "  const reqAxios = () => require('axios');",
            '  const jsxPlural = <div>Couples\'</div>;',
            "  navigator.sendBeacon('https://beacon.example.com');",
            '  const jsxUnclosed = <p>\'</p>;',
            "  fetch('https://after-unclosed-quote.example.com');",
            '  return a || b || nested || ws || es || xhr || loadAxios || reqAxios || jsxPlural || jsxUnclosed;',
            '}'
          ].join('\n')
        }
      ]);

      const detectedTypes = scan.findings.map((f) => `${f.line}:${f.type}`);
      expect(detectedTypes).toEqual([
        '1:axios',
        '4:fetch()',
        '5:fetch()',
        '6:fetch()',
        '7:WebSocket',
        '8:EventSource',
        '9:XMLHttpRequest',
        '10:axios',
        '11:axios',
        '13:sendBeacon()',
        '15:fetch()'
      ]);
      expect(scan.externalCallCount).toBe(11);
    });

    it('confirms zero unplanned external runtime APIs exist across live src/ files', () => {
      const srcFiles = [];
      const walk = (dirPath) => {
        for (const entry of fs.readdirSync(dirPath, { withFileTypes: true })) {
          const fullPath = path.join(dirPath, entry.name);
          if (entry.isDirectory()) {
            walk(fullPath);
          } else if (/\.(js|jsx|ts|tsx)$/.test(entry.name)) {
            srcFiles.push({
              path: path.relative(process.cwd(), fullPath).replace(/\\/g, '/'),
              content: fs.readFileSync(fullPath, 'utf8')
            });
          }
        }
      };
      walk(path.resolve(process.cwd(), 'src'));

      const scan = scanSourceForExternalApis(srcFiles);
      expect(scan.externalCallCount).toBe(0);
      expect(scan.findings).toEqual([]);
    });
  });

  describe('generateFinOpsRecommendations & formatLedgerMarkdown', () => {
    it('flags guardrail breaches and formats clean ledger Markdown with escaped table pipes', () => {
      const report = {
        generatedAt: '2026-12-04T00:00:00.000Z',
        label: 'Audit | Phase 3 & "Special"\nCheck',
        costSummary: {
          byModel: {
            'gemini|pro': {
              tier: 'pro|xhigh',
              steps: 8,
              inputTokens: 100_000,
              outputTokens: 50_000,
              cacheReadTokens: 10_000,
              totalUsd: 6.25
            }
          },
          totals: {
            steps: 10,
            inputTokens: 100_000,
            outputTokens: 50_000,
            cacheReadTokens: 10_000,
            totalTokens: 160_000,
            totalUsd: 6.25,
            totalAud: 9.6875,
            cacheHitRatioPct: 9.1,
            proSharePct: 80
          }
        },
        agentBreakdown: [
          {
            role: 'Builder | CTO',
            requestedModel: 'pro|high',
            steps: 8,
            totalUsd: 6.25
          }
        ],
        apiScan: {
          externalCallCount: 1,
          findings: [{ file: 'src/App.jsx', line: 10, type: 'fetch()' }]
        },
        ciSummary: {
          summaryText: '3 recent CI runs (~4.2 runner min) · Cloudflare Pages Free Tier'
        }
      };

      const recs = generateFinOpsRecommendations(report, PRICING_CONFIG);
      expect(recs).toHaveLength(4);
      expect(recs[0]).toContain('Detected 1 external runtime network call(s)');
      expect(recs[1]).toContain('exceeded $5.00 guardrail');
      expect(recs[2]).toContain('Prompt cache-hit ratio is 9.1% (<40%)');
      expect(recs[3]).toContain("High-tier ('pro') steps account for 80.0%");

      const markdown = formatLedgerMarkdown({ ...report, recommendations: recs });
      expect(markdown).toContain('## [2026-12-04] Audit \\| Phase 3 & "Special" Check');
      expect(markdown).toContain('- **External Runtime APIs (`src/`)**: 1 calls');
      expect(markdown).toContain('| `gemini\\|pro` | pro\\|xhigh | 8 |');
      expect(markdown).toContain('| Builder \\| CTO | pro\\|high | 8 | $6.2500 |');
    });

    it('reports within-guardrails status when metrics stay at or within thresholds', () => {
      const recs = generateFinOpsRecommendations(
        {
          costSummary: {
            totals: {
              steps: 4,
              totalUsd: 5.0,
              cacheHitRatioPct: 40,
              proSharePct: 70
            }
          },
          apiScan: { externalCallCount: 0 }
        },
        PRICING_CONFIG
      );

      expect(recs).toEqual([
        'Zero external runtime API calls detected in src/ — $0.00/mo runtime API spend maintained.',
        'Model tier routing and cache efficiency are within FinOps guardrails.'
      ]);
    });
  });
});
