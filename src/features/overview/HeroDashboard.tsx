import { useState, useRef, useEffect, useCallback, type CSSProperties } from 'react';
import {
  MoreHorizontal,
  Download,
  ShieldCheck,
  MessageSquarePlus,
  Sparkles,
  Check,
  Flame,
  ArrowRight,
  TrendingUp,
  Home,
  SlidersHorizontal,
  ChevronDown,
  Wand2
} from 'lucide-react';
import { GENERAL_INFO_DISCLAIMER } from '../../config/atoTaxConfig.ts';
import { formatMoney } from '../../utils/formatters.ts';
import { summariseExpensesByType } from '../../domain/categories.ts';
import {
  calculateCloseoutMetrics,
  calculateContextualInsight,
  getCalendarMonthContext
} from '../../domain/insights.ts';
import { calculateHouseholdMomentum, type MomentumActionTarget } from '../../domain/momentum.ts';
import { buildCalmSummaryText } from '../../domain/onboarding.ts';
import type {
  ActiveTab,
  ClosedMonthRecord,
  ContextualInsight,
  Expense,
  HouseholdCalculationResult,
  Partner,
  ScenarioConfig
} from '../../domain/types.ts';
import { FinancialCopilot } from './FinancialCopilot.tsx';

export interface HeroDashboardProps {
  data: HouseholdCalculationResult;
  scenarioMode: boolean;
  onboardingCompleted?: boolean;
  savingsTargetMonthly?: number;
  baselineSavingsTarget?: number;
  onSavingsChange?: (target: number) => void;
  expenses?: Expense[];
  partners?: Partner[];
  scenarios?: ScenarioConfig[];
  closedMonths?: ClosedMonthRecord[];
  onCloseMonth?: (record: ClosedMonthRecord) => void;
  onModelStressTest?: (insight: ContextualInsight) => void;
  onNavigateTab?: (tab: ActiveTab, subView?: string) => void;
  onOpenOnboarding?: () => void;
  onSkipOnboarding?: () => void;
  onOpenExport?: () => void;
  onOpenAssumptions?: () => void;
  onOpenFeedback?: () => void;
  onOpenAbout?: () => void;
}

export function HeroDashboard({
  data,
  scenarioMode,
  onboardingCompleted = true,
  savingsTargetMonthly,
  baselineSavingsTarget,
  onSavingsChange,
  expenses: propExpenses = [],
  partners = [],
  scenarios = [],
  closedMonths = [],
  onCloseMonth,
  onModelStressTest,
  onNavigateTab,
  onOpenOnboarding,
  onSkipOnboarding,
  onOpenExport,
  onOpenAssumptions,
  onOpenFeedback,
  onOpenAbout
}: HeroDashboardProps) {
  const [isMonthClosed, setIsMonthClosed] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
  const [isIntelligenceOpen, setIsIntelligenceOpen] = useState(false);
  const toolsMenuRef = useRef<HTMLDivElement | null>(null);
  const toolsBtnRef = useRef<HTMLButtonElement | null>(null);
  const closeMonthBtnRef = useRef<HTMLButtonElement | null>(null);
  const startNextBtnRef = useRef<HTMLButtonElement | null>(null);

  const closeMonthModal = useCallback(() => {
    setIsMonthClosed(false);
    closeMonthBtnRef.current?.focus();
  }, []);

  useEffect(() => {
    if (!isToolsOpen) return;
    const handleOutsideClick = (e: PointerEvent) => {
      if (toolsMenuRef.current && !toolsMenuRef.current.contains(e.target as Node)) {
        setIsToolsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsToolsOpen(false);
        toolsBtnRef.current?.focus();
      }
    };
    document.addEventListener('pointerdown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isToolsOpen]);

  useEffect(() => {
    if (!isMonthClosed) return;
    startNextBtnRef.current?.focus();
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        closeMonthModal();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMonthClosed, closeMonthModal]);

  const { baseline, scenario } = data;
  const current = scenarioMode && scenario ? scenario : baseline;

  const usable = current.combinedUsableMonthly || 0;
  const expenses = current.totalExpensesMonthly || 0;
  const superMonthly = current.totalSuperMonthly || 0;
  const buffer = current.netCashflowMonthly || 0;
  const rawTarget = Number(savingsTargetMonthly ?? 1500);
  const target = Number.isFinite(rawTarget) ? Math.max(0, rawTarget) : 1500;
  const freeAfterSavings = Math.max(0, buffer - target);

  const expenseList = Array.isArray(propExpenses) ? propExpenses : current.expenses || [];
  const { fixedMonthly: fixedExpensesVal } = summariseExpensesByType(expenseList);
  const flexibleExpensesVal = Math.max(0, expenses - fixedExpensesVal);

  const fixedPct = usable > 0 ? Math.min(100, Math.round((fixedExpensesVal / usable) * 100)) : 0;
  const flexPct = usable > 0 ? Math.min(100, Math.round((flexibleExpensesVal / usable) * 100)) : 0;
  const savingsPct = usable > 0 ? Math.min(100, Math.round((target / usable) * 100)) : 0;
  const freePct = usable > 0 ? Math.max(0, 100 - (fixedPct + flexPct + savingsPct)) : 0;

  const targetPct =
    target > 0
      ? Math.max(0, Math.min(100, Math.round((buffer / target) * 100)))
      : buffer >= 0
        ? 100
        : 0;
  const ringOffset = 339 - 339 * (targetPct / 100);

  const p1Initials = current.p1?.initials || 'AL';
  const p2Initials = current.p2?.initials || 'SM';
  const p1Name = current.p1?.name || 'Alex';
  const p2Name = current.p2?.name || 'Sam';

  const p1Usable = current.p1?.spendableIncomeMonthly || 0;
  const p2Usable = current.p2?.spendableIncomeMonthly || 0;

  const monthContext = getCalendarMonthContext();
  const contextualInsight = calculateContextualInsight({
    expenses: expenseList,
    netCashflowMonthly: buffer,
    savingsTargetMonthly: target,
    stressRiseMonthly: 500
  });
  const closeoutMetrics = calculateCloseoutMetrics(
    closedMonths,
    monthContext.currentYear,
    monthContext.monthKey
  );

  const rawBaselineTarget = Number(baselineSavingsTarget ?? target);
  const actualBaselineTarget = Number.isFinite(rawBaselineTarget)
    ? Math.max(0, rawBaselineTarget)
    : target;
  const actualBaselineBuffer = baseline.netCashflowMonthly || 0;
  const actualBaselineSaved = Math.max(0, Math.min(actualBaselineBuffer, actualBaselineTarget));
  const actualBaselineAhead = Math.max(0, actualBaselineBuffer - actualBaselineTarget);
  const actualBaselineHitTarget = actualBaselineBuffer >= actualBaselineTarget;
  const isTargetFunded = targetPct >= 100 && buffer > 0;

  const calmSummaryText = buildCalmSummaryText({
    netCashflowMonthly: buffer,
    savingsTargetMonthly: target,
    freeAfterSavings,
    expenseCount: expenseList.length
  });

  const momentum = calculateHouseholdMomentum({
    netCashflowMonthly: actualBaselineBuffer,
    savingsTargetMonthly: actualBaselineTarget,
    onboardingCompleted,
    partners,
    scenarios,
    closedMonths
  });

  const { nextMilestone } = momentum;

  const handleCloseMonth = () => {
    onCloseMonth?.({
      monthKey: monthContext.monthKey,
      closedAt: new Date().toISOString(),
      netCashflowMonthly: actualBaselineBuffer,
      savingsTargetMonthly: actualBaselineTarget,
      savedAmount: actualBaselineSaved,
      hitTarget: actualBaselineHitTarget
    });
    setIsMonthClosed(true);
  };

  const handleMomentumAction = (actionTarget: MomentumActionTarget) => {
    if (actionTarget === 'close_month') {
      handleCloseMonth();
      return;
    }
    if (actionTarget === 'onboarding') {
      onOpenOnboarding?.();
      return;
    }
    if (actionTarget === 'income') {
      onNavigateTab?.('income', 'super');
      return;
    }
    onNavigateTab?.(actionTarget);
  };

  const sliderMax = Math.max(
    3000,
    Math.ceil(Math.max(buffer, target, 2000) / 500) * 500
  );
  const sliderFillPct = Math.min(
    100,
    Math.max(0, Math.round((Math.min(target, sliderMax) / sliderMax) * 100))
  );
  const maxFundableTarget = Math.max(0, Math.floor(buffer / 50) * 50);
  const quickTargetPresets = [
    { label: '$500', value: 500 },
    { label: '$1k', value: 1000 },
    { label: '$1.5k', value: 1500 },
    { label: 'Max', value: maxFundableTarget }
  ];

  return (
    <section className="hero-dashboard-section calm-home-layout" aria-label="Monthly Household Overview">
      {/* Month & Partner Avatar Pill Header */}
      <div className="hero-top-row">
        <div className="month-pill-label">{monthContext.currentMonthName}</div>
        <div className="hero-top-actions">
          <div className="avatar-cluster">
            <div className="avatar-circle avatar-primary" title={p1Name}>
              {p1Initials}
            </div>
            <div className="avatar-circle avatar-secondary" title={p2Name}>
              {p2Initials}
            </div>
          </div>

          <div className="mobile-tools-wrap" ref={toolsMenuRef}>
            <button
              ref={toolsBtnRef}
              type="button"
              className="mobile-tools-btn"
              aria-label="Tools & settings"
              aria-haspopup="menu"
              aria-expanded={isToolsOpen}
              onClick={() => setIsToolsOpen((prev) => !prev)}
            >
              <MoreHorizontal size={18} />
            </button>

            {isToolsOpen && (
              <div className="mobile-tools-menu" role="menu">
                <button
                  type="button"
                  className="mobile-tools-item"
                  role="menuitem"
                  onClick={() => {
                    setIsToolsOpen(false);
                    onOpenOnboarding?.();
                  }}
                >
                  <Wand2 size={15} />
                  <span>60-Second Setup</span>
                </button>
                <button
                  type="button"
                  className="mobile-tools-item"
                  role="menuitem"
                  onClick={() => {
                    setIsToolsOpen(false);
                    onOpenExport?.();
                  }}
                >
                  <Download size={15} />
                  <span>Backup &amp; Export</span>
                </button>
                <button
                  type="button"
                  className="mobile-tools-item"
                  role="menuitem"
                  onClick={() => {
                    setIsToolsOpen(false);
                    onOpenAssumptions?.();
                  }}
                >
                  <ShieldCheck size={15} />
                  <span>ATO Rates &amp; Math</span>
                </button>
                <button
                  type="button"
                  className="mobile-tools-item"
                  role="menuitem"
                  onClick={() => {
                    setIsToolsOpen(false);
                    onOpenFeedback?.();
                  }}
                >
                  <MessageSquarePlus size={15} />
                  <span>Feedback &amp; Ideas</span>
                </button>
                <button
                  type="button"
                  className="mobile-tools-item"
                  role="menuitem"
                  onClick={() => {
                    setIsToolsOpen(false);
                    onOpenAbout?.();
                  }}
                >
                  <Sparkles size={15} />
                  <span>Free &amp; Local-First</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* First-Run 60-Second Setup Banner (non-blocking, safely dismissible) */}
      {!onboardingCompleted && (
        <div
          className="onboarding-welcome-banner"
          role="region"
          aria-label="60-second personal setup"
        >
          <div className="onboarding-welcome-copy">
            <span className="onboarding-welcome-eyebrow">60-Second Setup</span>
            <p className="onboarding-welcome-text">
              Replace the demo numbers with your own names, salaries &amp; savings goal.
            </p>
          </div>
          <div className="onboarding-welcome-actions">
            <button
              type="button"
              className="onboarding-welcome-cta"
              onClick={onOpenOnboarding}
            >
              <span>Personalise in 60s</span>
              <ArrowRight size={13} aria-hidden="true" />
            </button>
            <button
              type="button"
              className="onboarding-welcome-skip"
              onClick={onSkipOnboarding}
            >
              Skip &amp; explore demo
            </button>
          </div>
        </div>
      )}

      {/* Layer 1: Hero Freedom Card with Plain-Language Summary */}
      <div className="hero-cockpit-card calm-layer-hero">
        <div className="hero-main-banner">
          <div className="ring-container">
            <svg
              width="118"
              height="118"
              viewBox="0 0 118 118"
              className="progress-ring-svg"
              aria-hidden="true"
            >
              <circle cx="59" cy="59" r="54" className="ring-bg" />
              <circle
                cx="59"
                cy="59"
                r="54"
                className={`ring-bar${isTargetFunded ? ' ring-bar-complete' : ''}`}
                strokeDasharray="339"
                strokeDashoffset={ringOffset}
              />
            </svg>
            <div className="ring-inner-text">
              <div className="ring-pct-number">{targetPct}%</div>
              <div className="ring-pct-label">{isTargetFunded ? 'target hit' : 'of target'}</div>
            </div>
          </div>

          <div className="hero-number-col">
            <div className={`hero-hero-number ${buffer < 0 ? 'text-deficit' : 'text-surplus'}`}>
              {formatMoney(buffer)}
            </div>
            <div className="hero-free-subtext">
              left over. <span className="text-mint">{formatMoney(freeAfterSavings)}</span> free after
              savings.
            </div>
            {isTargetFunded && (
              <div className="hero-target-badge" aria-label="Monthly savings target funded">
                <Check size={12} aria-hidden="true" />
                <span>
                  {momentum.onTargetStreak >= 2
                    ? `Goal funded · ${momentum.onTargetStreak}-mo streak`
                    : 'Savings goal funded'}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Plain-Language Calm Summary */}
        <p className="hero-calm-summary">{calmSummaryText}</p>

        {/* Interactive Savings Goal Slider & Quick Chips */}
        <div className="hero-tactile-goal">
          <div className="hero-tactile-goal-top">
            <span className="hero-tactile-label">
              {scenarioMode ? 'Scenario savings goal' : 'Monthly savings goal'}
            </span>
            <div className="hero-goal-chips" role="group" aria-label="Quick savings goal presets">
              {quickTargetPresets.map((preset) => (
                <button
                  key={preset.label}
                  type="button"
                  aria-pressed={target === preset.value}
                  className={`hero-goal-chip${target === preset.value ? ' active' : ''}`}
                  onClick={() => onSavingsChange?.(preset.value)}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
          <input
            type="range"
            min={0}
            max={sliderMax}
            step={50}
            aria-label="Adjust monthly savings target slider"
            aria-valuetext={formatMoney(target)}
            className="hero-goal-slider"
            style={{ '--slider-fill': `${sliderFillPct}%` } as CSSProperties}
            value={Math.min(target, sliderMax)}
            onChange={(e) => {
              const parsed = Number(e.target.value);
              onSavingsChange?.(Number.isFinite(parsed) ? Math.max(0, parsed) : 0);
            }}
          />
        </div>

        {/* Segmented Cashflow Proportion Bar */}
        <div className="segmented-bar-container">
          <div className="segmented-flow-bar">
            <div
              className="flow-segment segment-fixed"
              style={{ width: `${fixedPct}%` }}
              title={`Fixed Commitments: ${fixedPct}%`}
            />
            <div
              className="flow-segment segment-flexible"
              style={{ width: `${flexPct}%` }}
              title={`Flexible Outgoings: ${flexPct}%`}
            />
            <div
              className="flow-segment segment-savings"
              style={{ width: `${savingsPct}%` }}
              title={`Savings Target: ${savingsPct}%`}
            />
            <div
              className="flow-segment segment-unspoken"
              style={{ width: `${freePct}%`, flex: usable > 0 && freePct > 0 ? 1 : 'none' }}
              title={`Unspoken For: ${freePct}%`}
            />
          </div>
          <div className="segmented-bar-labels">
            <span>Fixed {formatMoney(fixedExpensesVal)}</span>
            <span>Flexible {formatMoney(flexibleExpensesVal)}</span>
            <span className="text-mint">Yours {formatMoney(freeAfterSavings)}</span>
          </div>
        </div>
      </div>

      {/* Layer 2: Interactive 2x2 KPI Tiles & 1-Tap Quick Play */}
      <div className="calm-layer-actions">
        {/* 1-Tap Quick Play Impulse Strip */}
        <div className="quick-play-strip" role="group" aria-label="Quick play tools">
          <button
            type="button"
            className="quick-play-card"
            onClick={() => onNavigateTab?.('scenario', 'mortgage')}
          >
            <span className="quick-play-icon" aria-hidden="true">
              <SlidersHorizontal size={14} />
            </span>
            <span className="quick-play-label">Rate Hike</span>
          </button>
          <button
            type="button"
            className="quick-play-card"
            onClick={() => onNavigateTab?.('scenario', 'property')}
          >
            <span className="quick-play-icon" aria-hidden="true">
              <Home size={14} />
            </span>
            <span className="quick-play-label">Buy a Home</span>
          </button>
          <button
            type="button"
            className="quick-play-card"
            onClick={() => onNavigateTab?.('income', 'super')}
          >
            <span className="quick-play-icon" aria-hidden="true">
              <TrendingUp size={14} />
            </span>
            <span className="quick-play-label">Super Cap</span>
          </button>
        </div>

        {/* Interactive 2x2 KPI Bento Tiles (tappable live navigation) */}
        <div className="cashflow-flow-list kpi-bento-grid">
          <button
            type="button"
            className="flow-row kpi-tile-btn"
            onClick={() => onNavigateTab?.('income', 'salaries')}
          >
            <div className="kpi-tile-top">
              <div className="flow-row-title">Coming in</div>
              <ArrowRight size={13} className="kpi-tile-arrow" aria-hidden="true" />
            </div>
            <div className="flow-row-amount text-mint">{formatMoney(usable)}</div>
            <div className="flow-row-sub">
              {p1Name} {formatMoney(p1Usable)} · {p2Name} {formatMoney(p2Usable)}
            </div>
          </button>

          <button
            type="button"
            className="flow-row kpi-tile-btn"
            onClick={() => onNavigateTab?.('expenses')}
          >
            <div className="kpi-tile-top">
              <div className="flow-row-title">Going out</div>
              <ArrowRight size={13} className="kpi-tile-arrow" aria-hidden="true" />
            </div>
            <div className="flow-row-amount text-slate">{formatMoney(expenses)}</div>
            <div className="flow-row-sub">
              {expenseList.length} regular {expenseList.length === 1 ? 'outgoing' : 'outgoings'}
            </div>
          </button>

          <button
            type="button"
            className="flow-row kpi-tile-btn"
            onClick={() => onNavigateTab?.('income', 'super')}
          >
            <div className="kpi-tile-top">
              <div className="flow-row-title">Super building</div>
              <ArrowRight size={13} className="kpi-tile-arrow" aria-hidden="true" />
            </div>
            <div className="flow-row-amount text-slate">{formatMoney(superMonthly)}</div>
            <div className="flow-row-sub">{formatMoney(superMonthly * 12)} a year employer SG</div>
          </button>

          <div className="flow-row savings-target-row kpi-tile-static">
            <div className="kpi-tile-top">
              <div className="flow-row-title">Monthly savings target</div>
              <span className="kpi-funded-tag">{targetPct}%</span>
            </div>
            <div className="savings-target-control">
              <span className="savings-target-prefix" aria-hidden="true">
                $
              </span>
              <input
                type="number"
                min="0"
                step="100"
                aria-label="Monthly savings target"
                className="savings-target-input"
                value={target}
                onChange={(e) => {
                  const raw = Number(e.target.value);
                  const parsed = Number.isFinite(raw) ? Math.max(0, raw) : 0;
                  onSavingsChange?.(parsed);
                }}
              />
            </div>
            <div className="flow-row-sub">
              {scenarioMode ? 'Scenario goal' : 'Baseline goal'} · {targetPct}% funded
            </div>
          </div>
        </div>

        {/* Close Out Month Action Button */}
        <button
          ref={closeMonthBtnRef}
          type="button"
          className={`btn-close-month${closeoutMetrics.isCurrentMonthClosed ? ' btn-close-month-closed' : ''}`}
          onClick={handleCloseMonth}
        >
          {closeoutMetrics.isCurrentMonthClosed
            ? `${monthContext.currentMonthName} closed out ✓`
            : `Close out ${monthContext.currentMonthName}`}
        </button>
      </div>

      {/* Layer 3: Progressive-Disclosure Drawer for Household Intelligence & Couple Momentum */}
      <div className="calm-disclosure-section">
        <button
          type="button"
          className="calm-disclosure-toggle"
          aria-expanded={isIntelligenceOpen}
          aria-controls="calm-intelligence-drawer"
          onClick={() => setIsIntelligenceOpen((prev) => !prev)}
        >
          <div className="calm-disclosure-heading">
            <span className="calm-disclosure-title">
              Household Intelligence &amp; Couple Momentum
            </span>
            <span className="calm-disclosure-sub">
              {isIntelligenceOpen
                ? 'Hide detailed insights & milestones'
                : 'Tap to inspect tax brackets, 5-yr wealth & milestones'}
            </span>
          </div>

          <div className="calm-disclosure-meta">
            {momentum.onTargetStreak >= 1 && (
              <span className="momentum-streak-pill">
                <Flame size={12} aria-hidden="true" />
                <span>{momentum.onTargetStreak}-mo streak</span>
              </span>
            )}
            <span className="momentum-count-pill">
              {momentum.unlockedCount} / {momentum.totalCount} wins
            </span>
            <span
              className={`calm-disclosure-chevron${isIntelligenceOpen ? ' open' : ''}`}
              aria-hidden="true"
            >
              <ChevronDown size={16} />
            </span>
          </div>
        </button>

        {isIntelligenceOpen && (
          <div id="calm-intelligence-drawer" className="calm-disclosure-drawer">
            {/* Couple Momentum & Progress Milestones */}
            <div className="momentum-card" aria-label="Couple progress milestones">
              <div className="momentum-header">
                <div className="momentum-title-group">
                  <span className="momentum-eyebrow">Couple Momentum</span>
                  <h3 className="momentum-level-title">{momentum.levelLabel}</h3>
                </div>
                <div className="momentum-badges">
                  {momentum.onTargetStreak >= 1 && (
                    <span className="momentum-streak-pill">
                      <Flame size={12} aria-hidden="true" />
                      <span>{momentum.onTargetStreak}-mo streak</span>
                    </span>
                  )}
                  <span className="momentum-count-pill">
                    {momentum.unlockedCount} / {momentum.totalCount} wins
                  </span>
                </div>
              </div>

              <div
                className="momentum-progress-track"
                role="progressbar"
                aria-valuenow={momentum.progressPct}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-label={`Household milestones progress: ${momentum.unlockedCount} of ${momentum.totalCount}`}
              >
                <div
                  className="momentum-progress-fill"
                  style={{ width: `${momentum.progressPct}%` }}
                />
              </div>

              <div className="momentum-milestones-grid" role="list">
                {momentum.milestones.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    role="listitem"
                    aria-label={`${m.title}: ${m.unlocked ? 'Unlocked' : 'Not yet unlocked'}`}
                    className={`momentum-pill${m.unlocked ? ' momentum-pill-unlocked' : ' momentum-pill-actionable'}`}
                    title={m.summary}
                    onClick={() => handleMomentumAction(m.actionTarget)}
                  >
                    <span className="momentum-pill-marker" aria-hidden="true">
                      {m.unlocked ? <Check size={11} /> : <span className="momentum-dot" />}
                    </span>
                    <span className="momentum-pill-text">{m.title}</span>
                  </button>
                ))}
              </div>

              {nextMilestone ? (
                <div className="momentum-next-row">
                  <span className="momentum-next-copy">
                    <strong>Next win:</strong> {nextMilestone.summary}
                  </span>
                  <button
                    type="button"
                    className="momentum-next-btn"
                    onClick={() => handleMomentumAction(nextMilestone.actionTarget)}
                  >
                    <span>{nextMilestone.actionLabel}</span>
                    <ArrowRight size={13} aria-hidden="true" />
                  </button>
                </div>
              ) : (
                <div className="momentum-complete-banner">
                  <Sparkles size={14} aria-hidden="true" />
                  <span>All 5 household clarity milestones unlocked together.</span>
                </div>
              )}
            </div>

            {/* Contextual Intelligence Banner */}
            <div className="context-intel-card">
              <div className="intel-accent-bar" />
              <div className="intel-content">
                <div className="intel-text">{contextualInsight.headline}</div>
                {contextualInsight.canModel && (
                  <button
                    type="button"
                    className="intel-link"
                    onClick={() => onModelStressTest?.(contextualInsight)}
                  >
                    Model it →
                  </button>
                )}
              </div>
            </div>

            {/* Household Intelligence Copilot */}
            <FinancialCopilot
              data={data}
              savingsTargetMonthly={target}
              partners={[current.p1, current.p2]}
              expenses={expenseList}
            />
          </div>
        )}
      </div>

      {/* General Information & Non-Advice Notice */}
      <p className="compliance-estimate-note" role="note">
        {GENERAL_INFO_DISCLAIMER}
      </p>

      {/* Rewarding Month Closed Modal Overlay */}
      {isMonthClosed && (
        <div
          className="month-closed-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="month-closed-title"
          onClick={closeMonthModal}
        >
          <div className="month-closed-card" onClick={(e) => e.stopPropagation()}>
            <div className="celebrate-ring-wrapper">
              {actualBaselineHitTarget && (
                <div className="celebrate-burst" aria-hidden="true">
                  <span className="burst-spark burst-spark-1" />
                  <span className="burst-spark burst-spark-2" />
                  <span className="burst-spark burst-spark-3" />
                  <span className="burst-spark burst-spark-4" />
                  <span className="burst-spark burst-spark-5" />
                  <span className="burst-spark burst-spark-6" />
                  <span className="burst-spark burst-spark-7" />
                  <span className="burst-spark burst-spark-8" />
                </div>
              )}
              <svg
                width="132"
                height="132"
                viewBox="0 0 132 132"
                className="celebrate-svg"
                aria-hidden="true"
              >
                <circle cx="66" cy="66" r="54" className="celebrate-bg" />
                <circle
                  cx="66"
                  cy="66"
                  r="54"
                  className="celebrate-bar"
                  strokeDasharray="339"
                />
              </svg>
              <div className="celebrate-check">✓</div>
            </div>

            <div className="celebrate-text-group">
              <div id="month-closed-title" className="celebrate-title">
                {monthContext.currentMonthName} closed out
              </div>
              <div className="celebrate-desc">
                {actualBaselineHitTarget
                  ? `You put away ${formatMoney(actualBaselineTarget)} and still finished ${formatMoney(actualBaselineAhead)} ahead.`
                  : actualBaselineSaved > 0
                    ? `You put away ${formatMoney(actualBaselineSaved)} toward your ${formatMoney(actualBaselineTarget)} savings target.`
                    : `No net surplus recorded against your ${formatMoney(actualBaselineTarget)} savings target.`}
              </div>
            </div>

            <div className="celebrate-stats-row">
              <div className="celebrate-stat">
                <div className="stat-number">{closeoutMetrics.monthsOnTarget}</div>
                <div className="stat-label">
                  {closeoutMetrics.monthsOnTarget === 1 ? 'month on target' : 'months on target'}
                </div>
              </div>
              <div className="stat-divider" />
              <div className="celebrate-stat">
                <div className="stat-number">{formatMoney(closeoutMetrics.ytdSaved)}</div>
                <div className="stat-label">saved in {monthContext.currentYear}</div>
              </div>
              {momentum.onTargetStreak >= 1 && (
                <>
                  <div className="stat-divider" />
                  <div className="celebrate-stat">
                    <div className="stat-number">{momentum.onTargetStreak}</div>
                    <div className="stat-label">mo streak</div>
                  </div>
                </>
              )}
            </div>

            <button
              ref={startNextBtnRef}
              type="button"
              className="btn-start-next"
              onClick={closeMonthModal}
            >
              Start {monthContext.nextMonthName}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
