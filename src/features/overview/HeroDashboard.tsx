import { useState, useRef, useEffect, useCallback } from 'react';
import { MoreHorizontal, Download, ShieldCheck, MessageSquarePlus, Sparkles } from 'lucide-react';
import { formatMoney } from '../../utils/formatters.ts';
import { summariseExpensesByType } from '../../domain/categories.ts';
import {
  calculateCloseoutMetrics,
  calculateContextualInsight,
  getCalendarMonthContext
} from '../../domain/insights.ts';
import type {
  ClosedMonthRecord,
  ContextualInsight,
  Expense,
  HouseholdCalculationResult
} from '../../domain/types.ts';
import { FinancialCopilot } from './FinancialCopilot.tsx';

export interface HeroDashboardProps {
  data: HouseholdCalculationResult;
  scenarioMode: boolean;
  savingsTargetMonthly?: number;
  baselineSavingsTarget?: number;
  onSavingsChange?: (target: number) => void;
  expenses?: Expense[];
  closedMonths?: ClosedMonthRecord[];
  onCloseMonth?: (record: ClosedMonthRecord) => void;
  onModelStressTest?: (insight: ContextualInsight) => void;
  onOpenExport?: () => void;
  onOpenAssumptions?: () => void;
  onOpenFeedback?: () => void;
  onOpenPaywall?: () => void;
  trialDaysLeft?: number;
}

export function HeroDashboard({
  data,
  scenarioMode,
  savingsTargetMonthly,
  baselineSavingsTarget,
  onSavingsChange,
  expenses: propExpenses = [],
  closedMonths = [],
  onCloseMonth,
  onModelStressTest,
  onOpenExport,
  onOpenAssumptions,
  onOpenFeedback,
  onOpenPaywall,
  trialDaysLeft = 14
}: HeroDashboardProps) {
  const [isMonthClosed, setIsMonthClosed] = useState(false);
  const [isToolsOpen, setIsToolsOpen] = useState(false);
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

  return (
    <section className="hero-dashboard-section" aria-label="Monthly Household Overview">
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
                    onOpenPaywall?.();
                  }}
                >
                  <Sparkles size={15} />
                  <span>{trialDaysLeft > 0 ? `Trial · ${trialDaysLeft}d left` : 'Trial Expired'}</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Main Ring & Hero Surplus Display */}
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
              className="ring-bar"
              strokeDasharray="339"
              strokeDashoffset={ringOffset}
            />
          </svg>
          <div className="ring-inner-text">
            <div className="ring-pct-number">{targetPct}%</div>
            <div className="ring-pct-label">of target</div>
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
        </div>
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

      {/* Hairline Cashflow Flow Breakdown */}
      <div className="cashflow-flow-list">
        <div className="flow-row">
          <div className="flow-row-info">
            <div className="flow-row-title">Coming in</div>
            <div className="flow-row-sub">
              {p1Name} {formatMoney(p1Usable)} · {p2Name} {formatMoney(p2Usable)}
            </div>
          </div>
          <div className="flow-row-amount text-mint">{formatMoney(usable)}</div>
        </div>

        <div className="flow-row">
          <div className="flow-row-info">
            <div className="flow-row-title">Going out</div>
            <div className="flow-row-sub">
              {expenseList.length} regular {expenseList.length === 1 ? 'outgoing' : 'outgoings'}
            </div>
          </div>
          <div className="flow-row-amount text-slate">{formatMoney(expenses)}</div>
        </div>

        <div className="flow-row">
          <div className="flow-row-info">
            <div className="flow-row-title">Super building</div>
            <div className="flow-row-sub">{formatMoney(superMonthly * 12)} a year employer SG</div>
          </div>
          <div className="flow-row-amount text-slate">{formatMoney(superMonthly)}</div>
        </div>

        <div className="flow-row savings-target-row">
          <div className="flow-row-info">
            <div className="flow-row-title">Monthly savings target</div>
            <div className="flow-row-sub">
              {scenarioMode ? 'Scenario goal' : 'Baseline goal'} · {targetPct}% funded
            </div>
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
        </div>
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
