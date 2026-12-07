import { describe, it, expect } from 'vitest';
import { APP_VERSION } from '../config/version.ts';
import {
  GITHUB_ISSUES_NEW_URL,
  ROADMAP_FEATURE_OPTIONS,
  clampUsefulnessRating,
  buildFeedbackSummary,
  buildGitHubFeedbackUrl
} from './feedback.ts';

function findUnpairedSurrogateIndices(text: string): number[] {
  const unpaired: number[] = [];
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    if (code >= 0xd800 && code <= 0xdbff) {
      const next = i + 1 < text.length ? text.charCodeAt(i + 1) : 0;
      if (next >= 0xdc00 && next <= 0xdfff) {
        i += 1;
      } else {
        unpaired.push(i);
      }
    } else if (code >= 0xdc00 && code <= 0xdfff) {
      unpaired.push(i);
    }
  }
  return unpaired;
}

describe('feedback utility unit tests', () => {
  describe('ROADMAP_FEATURE_OPTIONS', () => {
    it('contains upcoming roadmap options and excludes already-shipped features', () => {
      const ids = ROADMAP_FEATURE_OPTIONS.map((opt) => opt.id);
      expect(ids.length).toBeGreaterThanOrEqual(5);
      expect(new Set(ids).size).toBe(ids.length);

      expect(ids).not.toContain('rate_hike');
      expect(ids).not.toContain('super_co_contrib');
      expect(ids).not.toContain('parental_leave');
      expect(ids).not.toContain('property_planner');

      expect(ids).toEqual([
        'hecs_payoff',
        'pdf_export',
        'offset_redraw',
        'childcare_ccs',
        'couples_sync'
      ]);

      for (const option of ROADMAP_FEATURE_OPTIONS) {
        expect(option.label.trim().length).toBeGreaterThan(0);
      }
    });
  });

  describe('clampUsefulnessRating', () => {
    it('clamps out-of-range values to [1, 5] and rounds fractional values', () => {
      expect(clampUsefulnessRating(0)).toBe(1);
      expect(clampUsefulnessRating(-3)).toBe(1);
      expect(clampUsefulnessRating(0.4)).toBe(1);
      expect(clampUsefulnessRating(1)).toBe(1);
      expect(clampUsefulnessRating(2.4)).toBe(2);
      expect(clampUsefulnessRating(2.6)).toBe(3);
      expect(clampUsefulnessRating(5)).toBe(5);
      expect(clampUsefulnessRating(6)).toBe(5);
      expect(clampUsefulnessRating(99)).toBe(5);
    });

    it('defaults non-finite ratings (NaN, Infinity, -Infinity) to 5', () => {
      expect(clampUsefulnessRating(Number.NaN)).toBe(5);
      expect(clampUsefulnessRating(Number.POSITIVE_INFINITY)).toBe(5);
      expect(clampUsefulnessRating(Number.NEGATIVE_INFINITY)).toBe(5);
    });
  });

  describe('buildFeedbackSummary', () => {
    it('formats rating, resolved feature labels, trimmed comment, and version', () => {
      const summary = buildFeedbackSummary({
        usefulness: 4,
        selectedFeatureIds: ['hecs_payoff', 'offset_redraw'],
        comment: '  Love the FY 2026-27 math!  ',
        appVersion: '1.8.0'
      });

      expect(summary).toBe(
        [
          'Tandem App Feedback (v1.8.0):',
          '- Rating: 4/5',
          '- Desired Features: 🎓 HECS/HELP Indexation & Debt Freedom Countdown, 🏦 Mortgage Offset & Extra Repayment Simulator',
          '- Comments: Love the FY 2026-27 math!'
        ].join('\n')
      );
    });

    it('preserves unknown feature IDs and filters empty or whitespace-only entries', () => {
      const summary = buildFeedbackSummary({
        usefulness: 2.6,
        selectedFeatureIds: ['pdf_export', 'custom_offset_model', '', '   '],
        comment: 'Detailed scenario comparison helps.',
        appVersion: '1.7.1'
      });

      expect(summary).toContain('- Rating: 3/5');
      expect(summary).toContain(
        '- Desired Features: 📄 PDF Bank-Ready Household Report Exporter, custom_offset_model'
      );
    });

    it('applies fallbacks for empty selections, whitespace comments, and blank appVersion', () => {
      const summary = buildFeedbackSummary({
        usefulness: 0,
        selectedFeatureIds: [],
        comment: '   \n\t  ',
        appVersion: '   '
      });

      expect(summary).toBe(
        [
          `Tandem App Feedback (v${APP_VERSION}):`,
          '- Rating: 1/5',
          '- Desired Features: None selected',
          '- Comments: None'
        ].join('\n')
      );
    });

    it('handles coerced non-array selectedFeatureIds safely', () => {
      const summary = buildFeedbackSummary({
        usefulness: Number.NaN,
        selectedFeatureIds: null as unknown as string[],
        comment: '',
        appVersion: ''
      });

      expect(summary).toContain(`Tandem App Feedback (v${APP_VERSION}):`);
      expect(summary).toContain('- Rating: 5/5');
      expect(summary).toContain('- Desired Features: None selected');
      expect(summary).toContain('- Comments: None');
    });
  });

  describe('buildGitHubFeedbackUrl', () => {
    it('constructs a pre-filled GitHub new-issue URL with expected query parameters', () => {
      const urlString = buildGitHubFeedbackUrl({
        usefulness: 4.2,
        selectedFeatureIds: ['childcare_ccs', 'couples_sync'],
        comment: 'Great local-first privacy posture.',
        appVersion: '1.7.0'
      });

      const parsed = new URL(urlString);
      expect(`${parsed.origin}${parsed.pathname}`).toBe(GITHUB_ISSUES_NEW_URL);
      expect(parsed.searchParams.get('labels')).toBe('feedback');
      expect(parsed.searchParams.get('title')).toBe('[Feedback] 4/5 — Project Tandem v1.7.0');
      expect(parsed.searchParams.get('body')).toBe(
        [
          'Tandem App Feedback (v1.7.0):',
          '- Rating: 4/5',
          '- Desired Features: 🧸 Childcare Subsidy (CCS) & Return-to-Work Modeler, 🔄 Encrypted Couples Sync (Zero-Knowledge)',
          '- Comments: Great local-first privacy posture.'
        ].join('\n')
      );
    });

    it('uses clamped rating and APP_VERSION fallback version in URL title when inputs are invalid', () => {
      const urlString = buildGitHubFeedbackUrl({
        usefulness: 9,
        selectedFeatureIds: [],
        comment: 'Test',
        appVersion: '  '
      });

      const parsed = new URL(urlString);
      expect(parsed.searchParams.get('title')).toBe(`[Feedback] 5/5 — Project Tandem v${APP_VERSION}`);
    });

    it('does not truncate a body of exact 1500 characters and truncates at 1501+ characters', () => {
      const basePrefix = buildFeedbackSummary({
        usefulness: 5,
        selectedFeatureIds: [],
        comment: 'X',
        appVersion: '1.7.0'
      }).slice(0, -1);

      const exact1500Comment = 'a'.repeat(1500 - basePrefix.length);
      const exactUrl = new URL(
        buildGitHubFeedbackUrl({
          usefulness: 5,
          selectedFeatureIds: [],
          comment: exact1500Comment,
          appVersion: '1.7.0'
        })
      );
      const exactBody = exactUrl.searchParams.get('body') || '';
      expect(exactBody.length).toBe(1500);
      expect(exactBody.endsWith('\n… (truncated)')).toBe(false);

      const overLimitComment = 'a'.repeat(1501 - basePrefix.length);
      const overUrl = new URL(
        buildGitHubFeedbackUrl({
          usefulness: 5,
          selectedFeatureIds: [],
          comment: overLimitComment,
          appVersion: '1.7.0'
        })
      );
      const overBody = overUrl.searchParams.get('body') || '';
      expect(overBody.length).toBe(1500);
      expect(overBody.endsWith('\n… (truncated)')).toBe(true);
    });

    it('protects UTF-16 surrogate pairs when truncation lands mid-emoji near index 1485', () => {
      const truncationSuffix = '\n… (truncated)';
      const maxChars = 1500;
      const cutLimit = maxChars - truncationSuffix.length; // 1486

      const basePrefix = buildFeedbackSummary({
        usefulness: 5,
        selectedFeatureIds: [],
        comment: 'X',
        appVersion: '1.7.0'
      }).slice(0, -1);

      // Position '🏡' (2 UTF-16 code units: 0xD83C 0xDFE1) at indices [1485, 1486] of the summary
      const padBeforeEmoji = 'a'.repeat(cutLimit - 1 - basePrefix.length);
      const comment = `${padBeforeEmoji}🏡${'z'.repeat(40)}`;

      const fullSummary = buildFeedbackSummary({
        usefulness: 5,
        selectedFeatureIds: [],
        comment,
        appVersion: '1.7.0'
      });
      expect(fullSummary.charCodeAt(cutLimit - 1)).toBe(0xd83c);
      expect(fullSummary.charCodeAt(cutLimit)).toBe(0xdfe1);

      const urlString = buildGitHubFeedbackUrl({
        usefulness: 5,
        selectedFeatureIds: [],
        comment,
        appVersion: '1.7.0'
      });

      const bodyParam = new URL(urlString).searchParams.get('body') || '';
      expect(bodyParam.length).toBe(maxChars - 1);
      expect(bodyParam.endsWith(truncationSuffix)).toBe(true);

      const contentBeforeSuffix = bodyParam.slice(0, bodyParam.length - truncationSuffix.length);
      const lastCharCode = contentBeforeSuffix.charCodeAt(contentBeforeSuffix.length - 1);
      expect(lastCharCode < 0xd800 || lastCharCode > 0xdbff).toBe(true);
      expect(findUnpairedSurrogateIndices(bodyParam)).toEqual([]);
      expect(bodyParam).not.toContain('\uFFFD');
    });

    it('preserves a complete surrogate pair that finishes cleanly before the truncation cut', () => {
      const truncationSuffix = '\n… (truncated)';
      const cutLimit = 1500 - truncationSuffix.length; // 1486

      const basePrefix = buildFeedbackSummary({
        usefulness: 5,
        selectedFeatureIds: [],
        comment: 'X',
        appVersion: '1.7.0'
      }).slice(0, -1);

      // Position '🏡' at indices [1484, 1485] so both code units fit within 1486
      const padBeforeEmoji = 'a'.repeat(cutLimit - 2 - basePrefix.length);
      const comment = `${padBeforeEmoji}🏡${'z'.repeat(40)}`;

      const urlString = buildGitHubFeedbackUrl({
        usefulness: 5,
        selectedFeatureIds: [],
        comment,
        appVersion: '1.7.0'
      });

      const bodyParam = new URL(urlString).searchParams.get('body') || '';
      expect(bodyParam.length).toBe(1500);
      expect(bodyParam.endsWith(`🏡${truncationSuffix}`)).toBe(true);
      expect(findUnpairedSurrogateIndices(bodyParam)).toEqual([]);
    });
  });
});
