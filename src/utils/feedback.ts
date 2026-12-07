import { APP_VERSION } from '../config/version.ts';

export const GITHUB_ISSUES_NEW_URL = 'https://github.com/ibram-saleeb/project-tandem/issues/new';

export interface RoadmapFeatureOption {
  id: string;
  label: string;
}

export const ROADMAP_FEATURE_OPTIONS: readonly RoadmapFeatureOption[] = [
  { id: 'hecs_payoff', label: '🎓 HECS/HELP Indexation & Debt Freedom Countdown' },
  { id: 'pdf_export', label: '📄 PDF Bank-Ready Household Report Exporter' },
  { id: 'offset_redraw', label: '🏦 Mortgage Offset & Extra Repayment Simulator' },
  { id: 'childcare_ccs', label: '🧸 Childcare Subsidy (CCS) & Return-to-Work Modeler' },
  { id: 'couples_sync', label: '🔄 Encrypted Couples Sync (Zero-Knowledge)' }
] as const;

export interface FeedbackSummaryInput {
  usefulness: number;
  selectedFeatureIds: string[];
  comment: string;
  appVersion: string;
}

const MAX_ISSUE_BODY_CHARS = 1500;
const TRUNCATION_SUFFIX = '\n… (truncated)';

/**
 * Normalises a star rating to an integer between 1 and 5.
 */
export function clampUsefulnessRating(value: number): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 5;
  return Math.min(5, Math.max(1, Math.round(num)));
}

/**
 * Formats user feedback into a structured Markdown summary safe for clipboard or GitHub Issues.
 */
export function buildFeedbackSummary({
  usefulness,
  selectedFeatureIds,
  comment,
  appVersion
}: FeedbackSummaryInput): string {
  const rating = clampUsefulnessRating(usefulness);
  const labelById = new Map(ROADMAP_FEATURE_OPTIONS.map((opt) => [opt.id, opt.label]));
  const selectedLabels = Array.isArray(selectedFeatureIds)
    ? selectedFeatureIds
        .map((id) => labelById.get(id) || id)
        .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];

  const featureSummary = selectedLabels.length > 0 ? selectedLabels.join(', ') : 'None selected';
  const trimmedComment = typeof comment === 'string' && comment.trim() ? comment.trim() : 'None';
  const cleanVersion = typeof appVersion === 'string' && appVersion.trim() ? appVersion.trim() : APP_VERSION;

  return [
    `Tandem App Feedback (v${cleanVersion}):`,
    `- Rating: ${rating}/5`,
    `- Desired Features: ${featureSummary}`,
    `- Comments: ${trimmedComment}`
  ].join('\n');
}

/**
 * Builds a pre-filled GitHub new-issue URL for zero-backend, explicit user-initiated feedback delivery.
 */
export function buildGitHubFeedbackUrl(input: FeedbackSummaryInput): string {
  const rating = clampUsefulnessRating(input.usefulness);
  const cleanVersion =
    typeof input.appVersion === 'string' && input.appVersion.trim() ? input.appVersion.trim() : APP_VERSION;

  let body = buildFeedbackSummary(input);
  if (body.length > MAX_ISSUE_BODY_CHARS) {
    let cut = body.slice(0, MAX_ISSUE_BODY_CHARS - TRUNCATION_SUFFIX.length);
    const lastCode = cut.charCodeAt(cut.length - 1);
    if (lastCode >= 0xd800 && lastCode <= 0xdbff) {
      cut = cut.slice(0, -1);
    }
    body = `${cut}${TRUNCATION_SUFFIX}`;
  }

  const params = new URLSearchParams({
    labels: 'feedback',
    title: `[Feedback] ${rating}/5 — Project Tandem v${cleanVersion}`,
    body
  });

  return `${GITHUB_ISSUES_NEW_URL}?${params.toString()}`;
}
