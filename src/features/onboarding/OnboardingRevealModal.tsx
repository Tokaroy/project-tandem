import { useState, useMemo, useEffect, useRef, type CSSProperties, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, Check, Sparkles, X } from 'lucide-react';
import { ATO_TAX_CONFIG } from '../../config/atoTaxConfig.ts';
import { annualiseAmount } from '../../domain/calculator.ts';
import {
  buildOnboardingPreview,
  derivePartnerInitials,
  type OnboardingDraft
} from '../../domain/onboarding.ts';
import type { AppState, Partner } from '../../domain/types.ts';
import { formatMoney } from '../../utils/formatters.ts';

export type OnboardingStep = 1 | 2 | 3 | 4;

export interface OnboardingRevealModalProps {
  isOpen: boolean;
  appState: AppState;
  onComplete: (payload: { partners: Partner[]; savingsTargetMonthly: number }) => void;
  onSkip: () => void;
  onClose: () => void;
}

const GOAL_PRESETS = [
  { label: '$500', value: 500 },
  { label: '$1k', value: 1000 },
  { label: '$1.5k', value: 1500 },
  { label: '$2.5k', value: 2500 }
] as const;

const FOCUSABLE_SELECTOR =
  'button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function buildInitialDraft(appState: AppState): OnboardingDraft {
  const p1 = appState.partners[0];
  const p2 = appState.partners[1];
  const p1Annual = p1 ? Math.round(annualiseAmount(p1.salary, p1.salaryFrequency)) : 120000;
  const p2Annual = p2 ? Math.round(annualiseAmount(p2.salary, p2.salaryFrequency)) : 85000;

  return {
    partner1Name: p1?.name || 'Alex',
    partner2Name: p2?.name || 'Sam',
    partner1Salary: p1Annual,
    partner2Salary: p2Annual,
    savingsTargetMonthly: appState.savingsTargetMonthly ?? 1500
  };
}

export function OnboardingRevealModal({
  isOpen,
  appState,
  onComplete,
  onSkip,
  onClose
}: OnboardingRevealModalProps) {
  if (!isOpen) return null;

  return (
    <OnboardingRevealModalContent
      appState={appState}
      onComplete={onComplete}
      onSkip={onSkip}
      onClose={onClose}
    />
  );
}

interface OnboardingRevealModalContentProps {
  appState: AppState;
  onComplete: (payload: { partners: Partner[]; savingsTargetMonthly: number }) => void;
  onSkip: () => void;
  onClose: () => void;
}

function OnboardingRevealModalContent({
  appState,
  onComplete,
  onSkip,
  onClose
}: OnboardingRevealModalContentProps) {
  const [step, setStep] = useState<OnboardingStep>(1);
  const [draft, setDraft] = useState<OnboardingDraft>(() => buildInitialDraft(appState));

  const cardRef = useRef<HTMLDivElement | null>(null);
  const firstInputRef = useRef<HTMLInputElement | null>(null);
  const finishBtnRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    return () => {
      previouslyFocused?.focus();
    };
  }, []);

  useEffect(() => {
    if (step === 4) {
      finishBtnRef.current?.focus();
    } else {
      firstInputRef.current?.focus();
    }
  }, [step]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && cardRef.current) {
        const focusables = Array.from(
          cardRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR)
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  const preview = useMemo(() => buildOnboardingPreview(appState, draft), [appState, draft]);

  const p1DisplayName = draft.partner1Name.trim() || 'Partner 1';
  const p2DisplayName = draft.partner2Name.trim() || 'Partner 2';
  const p1Initials = derivePartnerInitials(p1DisplayName, 'P1');
  const p2Initials = derivePartnerInitials(p2DisplayName, 'P2');

  const sliderMax = Math.max(
    3500,
    Math.ceil(Math.max(preview.monthlySurplus, draft.savingsTargetMonthly, 2500) / 500) * 500
  );
  const sliderFillPct = Math.min(
    100,
    Math.max(0, Math.round((Math.min(draft.savingsTargetMonthly, sliderMax) / sliderMax) * 100))
  );

  const handleStepSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (step < 4) {
      setStep((prev) => (prev + 1) as OnboardingStep);
      return;
    }
    onComplete({
      partners: preview.partners,
      savingsTargetMonthly: preview.savingsTargetMonthly
    });
  };

  return (
    <div
      className="onboarding-overlay"
      role="dialog"
      aria-modal="true"
      aria-labelledby="onboarding-reveal-title"
      onClick={onClose}
    >
      <div
        ref={cardRef}
        className="onboarding-card"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Progress & Close Row */}
        <div className="onboarding-header">
          <div className="onboarding-step-meta">
            <span className="onboarding-eyebrow">
              {step < 4 ? `Step ${step} of 3 · 60-Second Setup` : 'Your Freedom Number'}
            </span>
            <div className="onboarding-progress-dots" aria-hidden="true">
              {[1, 2, 3, 4].map((idx) => (
                <span
                  key={idx}
                  className={`onboarding-dot${step === idx ? ' active' : step > idx ? ' complete' : ''}`}
                />
              ))}
            </div>
          </div>

          <button
            type="button"
            className="onboarding-close-btn"
            aria-label="Close setup"
            onClick={onClose}
          >
            <X size={16} aria-hidden="true" />
          </button>
        </div>

        <form className="onboarding-form" onSubmit={handleStepSubmit}>
          {/* Step 1: Partner Names */}
          {step === 1 && (
            <div className="onboarding-body">
              <div className="onboarding-title-group">
                <h2 id="onboarding-reveal-title" className="onboarding-title">
                  Who&apos;s planning together?
                </h2>
                <p className="onboarding-subtitle">
                  Personalise Tandem with your names. Everything stays 100% private on this device.
                </p>
              </div>

              <div className="onboarding-avatar-preview" aria-hidden="true">
                <div className="onboarding-avatar onboarding-avatar-p1">{p1Initials}</div>
                <span className="onboarding-avatar-amp">&amp;</span>
                <div className="onboarding-avatar onboarding-avatar-p2">{p2Initials}</div>
              </div>

              <div className="onboarding-fields-grid">
                <label className="onboarding-field">
                  <span className="onboarding-field-label">Partner 1 name</span>
                  <input
                    ref={firstInputRef}
                    type="text"
                    className="onboarding-input"
                    aria-label="Partner 1 name"
                    maxLength={28}
                    placeholder="e.g. Alex"
                    value={draft.partner1Name}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, partner1Name: e.target.value }))
                    }
                  />
                </label>

                <label className="onboarding-field">
                  <span className="onboarding-field-label">Partner 2 name</span>
                  <input
                    type="text"
                    className="onboarding-input"
                    aria-label="Partner 2 name"
                    maxLength={28}
                    placeholder="e.g. Sam"
                    value={draft.partner2Name}
                    onChange={(e) =>
                      setDraft((prev) => ({ ...prev, partner2Name: e.target.value }))
                    }
                  />
                </label>
              </div>
            </div>
          )}

          {/* Step 2: Gross Annual Salaries */}
          {step === 2 && (
            <div className="onboarding-body">
              <div className="onboarding-title-group">
                <h2 id="onboarding-reveal-title" className="onboarding-title">
                  What are your gross annual salaries?
                </h2>
                <p className="onboarding-subtitle">
                  We apply FY 2026–27 ATO tax brackets, Medicare levy, and{' '}
                  {ATO_TAX_CONFIG.defaultSuperGuaranteeRate}% Super Guarantee instantly on-device.
                </p>
              </div>

              <div className="onboarding-fields-grid">
                <label className="onboarding-field">
                  <span className="onboarding-field-label">{p1DisplayName}&apos;s gross salary / yr</span>
                  <div className="onboarding-currency-wrap">
                    <span className="onboarding-currency-prefix" aria-hidden="true">
                      $
                    </span>
                    <input
                      ref={firstInputRef}
                      type="number"
                      min="0"
                      step="1000"
                      className="onboarding-currency-input"
                      aria-label="Partner 1 gross annual salary"
                      value={draft.partner1Salary}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraft((prev) => ({
                          ...prev,
                          partner1Salary: Number.isFinite(val) ? Math.max(0, val) : 0
                        }));
                      }}
                    />
                  </div>
                </label>

                <label className="onboarding-field">
                  <span className="onboarding-field-label">{p2DisplayName}&apos;s gross salary / yr</span>
                  <div className="onboarding-currency-wrap">
                    <span className="onboarding-currency-prefix" aria-hidden="true">
                      $
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      className="onboarding-currency-input"
                      aria-label="Partner 2 gross annual salary"
                      value={draft.partner2Salary}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setDraft((prev) => ({
                          ...prev,
                          partner2Salary: Number.isFinite(val) ? Math.max(0, val) : 0
                        }));
                      }}
                    />
                  </div>
                </label>
              </div>

              <div className="onboarding-live-strip">
                <span>Estimated combined take-home</span>
                <strong>{formatMoney(preview.combinedUsableMonthly)}/mo</strong>
              </div>
            </div>
          )}

          {/* Step 3: Monthly Savings Goal */}
          {step === 3 && (
            <div className="onboarding-body">
              <div className="onboarding-title-group">
                <h2 id="onboarding-reveal-title" className="onboarding-title">
                  Set your monthly savings goal
                </h2>
                <p className="onboarding-subtitle">
                  How much would you love to put aside together each month before guilt-free
                  spending?
                </p>
              </div>

              <div className="onboarding-goal-box">
                <div className="onboarding-currency-wrap">
                  <span className="onboarding-currency-prefix" aria-hidden="true">
                    $
                  </span>
                  <input
                    ref={firstInputRef}
                    type="number"
                    min="0"
                    step="50"
                    className="onboarding-currency-input"
                    aria-label="Onboarding monthly savings goal"
                    value={draft.savingsTargetMonthly}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDraft((prev) => ({
                        ...prev,
                        savingsTargetMonthly: Number.isFinite(val) ? Math.max(0, val) : 0
                      }));
                    }}
                  />
                  <span className="onboarding-currency-suffix">/mo</span>
                </div>

                <input
                  type="range"
                  min={0}
                  max={sliderMax}
                  step={50}
                  aria-label="Onboarding monthly savings goal slider"
                  aria-valuetext={formatMoney(draft.savingsTargetMonthly)}
                  className="hero-goal-slider"
                  style={{ '--slider-fill': `${sliderFillPct}%` } as CSSProperties}
                  value={Math.min(draft.savingsTargetMonthly, sliderMax)}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setDraft((prev) => ({
                      ...prev,
                      savingsTargetMonthly: Number.isFinite(val) ? Math.max(0, val) : 0
                    }));
                  }}
                />

                <div className="hero-goal-chips" role="group" aria-label="Onboarding savings presets">
                  {GOAL_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      aria-pressed={draft.savingsTargetMonthly === preset.value}
                      className={`hero-goal-chip${draft.savingsTargetMonthly === preset.value ? ' active' : ''}`}
                      onClick={() =>
                        setDraft((prev) => ({ ...prev, savingsTargetMonthly: preset.value }))
                      }
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="onboarding-live-strip">
                <span>Current funding coverage</span>
                <strong>{preview.targetPct}% funded</strong>
              </div>
            </div>
          )}

          {/* Step 4: Freedom-Number Reveal */}
          {step === 4 && (
            <div className="onboarding-body onboarding-reveal-body">
              <div className="onboarding-reveal-badge">
                <Sparkles size={13} aria-hidden="true" />
                <span>
                  {p1DisplayName} &amp; {p2DisplayName} · Monthly Freedom Number
                </span>
              </div>

              <h2 id="onboarding-reveal-title" className="onboarding-reveal-number">
                {formatMoney(preview.freeAfterSavings)}
                <span className="onboarding-reveal-unit">/mo</span>
              </h2>

              <p className="onboarding-reveal-caption">
                guilt-free after all outgoings &amp; your {formatMoney(preview.savingsTargetMonthly)}{' '}
                savings goal
              </p>

              <p className="onboarding-reveal-summary">{preview.summaryText}</p>

              <div className="onboarding-reveal-stats">
                <div className="onboarding-reveal-stat">
                  <span className="onboarding-stat-label">Take-home</span>
                  <span className="onboarding-stat-value text-mint">
                    {formatMoney(preview.combinedUsableMonthly)}
                  </span>
                </div>
                <div className="onboarding-reveal-stat">
                  <span className="onboarding-stat-label">Left over</span>
                  <span
                    className={`onboarding-stat-value ${preview.monthlySurplus < 0 ? 'text-deficit' : 'text-surplus'}`}
                  >
                    {formatMoney(preview.monthlySurplus)}
                  </span>
                </div>
                <div className="onboarding-reveal-stat">
                  <span className="onboarding-stat-label">Super / mo</span>
                  <span className="onboarding-stat-value text-slate">
                    {formatMoney(preview.totalSuperMonthly)}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* Footer Navigation */}
          <div className="onboarding-footer">
            {step === 1 ? (
              <button
                type="button"
                className="onboarding-skip-btn"
                onClick={onSkip}
              >
                Skip &amp; explore demo
              </button>
            ) : (
              <button
                type="button"
                className="onboarding-back-btn"
                onClick={() => setStep((prev) => (prev - 1) as OnboardingStep)}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Back</span>
              </button>
            )}

            <div className="onboarding-footer-right">
              {step > 1 && step < 4 && (
                <button
                  type="button"
                  className="onboarding-skip-btn"
                  onClick={onSkip}
                >
                  Skip &amp; explore demo
                </button>
              )}

              {step < 4 ? (
                <button type="submit" className="onboarding-primary-btn">
                  <span>{step === 3 ? 'Reveal my freedom number' : 'Continue'}</span>
                  <ArrowRight size={14} aria-hidden="true" />
                </button>
              ) : (
                <button
                  ref={finishBtnRef}
                  type="submit"
                  className="onboarding-primary-btn"
                >
                  <Check size={15} aria-hidden="true" />
                  <span>Enter Calm Home</span>
                </button>
              )}
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
