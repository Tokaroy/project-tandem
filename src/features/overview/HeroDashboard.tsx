import { useState, useRef, useEffect } from 'react';
import { MoreHorizontal, Download, ShieldCheck, MessageSquarePlus, Sparkles } from 'lucide-react';
import { formatMoney } from '../../utils/formatters.ts';
import { summariseExpensesByType } from '../../domain/categories.ts';
import type { Expense, HouseholdCalculationResult } from '../../domain/types.ts';
import { FinancialCopilot } from './FinancialCopilot.tsx';

export interface HeroDashboardProps {
  data: HouseholdCalculationResult;
  scenarioMode: boolean;
  savingsTargetMonthly?: number;
  onSavingsChange?: (target: number) => void;
  expenses?: Expense[];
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
  onSavingsChange: _onSavingsChange,
  expenses: propExpenses = [],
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
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMonthClosed(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isMonthClosed]);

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

  const targetPct = target > 0 ? Math.max(0, Math.min(100, Math.round((buffer / target) * 100))) : 100;
  const ringOffset = 339 - 339 * (targetPct / 100);

  const p1Initials = current.p1?.initials || 'AL';
  const p2Initials = current.p2?.initials || 'SM';
  const p1Name = current.p1?.name || 'Alex';
  const p2Name = current.p2?.name || 'Sam';

  const p1Usable = current.p1?.spendableIncomeMonthly || 0;
  const p2Usable = current.p2?.spendableIncomeMonthly || 0;

  return (
    <section className="hero-dashboard-section" aria-label="Monthly Household Overview">
      {/* Month & Partner Avatar Pill Header */}
      <div className="hero-top-row">
        <div className="month-pill-label">August</div>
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
          <svg width="118" height="118" viewBox="0 0 118 118" className="progress-ring-svg">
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
          <div className="hero-hero-number text-surplus">{formatMoney(buffer)}</div>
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
      </div>

      {/* Contextual Intelligence Banner */}
      <div className="context-intel-card">
        <div className="intel-accent-bar" />
        <div className="intel-content">
          <div className="intel-text">
            Rent is 55% of your spending. A $500 rise still clears your savings target.
          </div>
          <div className="intel-link">Model it →</div>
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
        type="button"
        className="btn-close-month"
        onClick={() => setIsMonthClosed(true)}
      >
        Close out August
      </button>

      {/* Rewarding Month Closed Modal Overlay */}
      {isMonthClosed && (
        <div
          className="month-closed-overlay"
          role="dialog"
          aria-modal="true"
          aria-labelledby="month-closed-title"
          onClick={() => setIsMonthClosed(false)}
        >
          <div className="month-closed-card" onClick={(e) => e.stopPropagation()}>
            <div className="celebrate-ring-wrapper">
              <svg width="132" height="132" viewBox="0 0 132 132" className="celebrate-svg">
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
                August closed out
              </div>
              <div className="celebrate-desc">
                You put away {formatMoney(target)} and still finished {formatMoney(freeAfterSavings)}{' '}
                ahead.
              </div>
            </div>

            <div className="celebrate-stats-row">
              <div className="celebrate-stat">
                <div className="stat-number">7</div>
                <div className="stat-label">months on target</div>
              </div>
              <div className="stat-divider" />
              <div className="celebrate-stat">
                <div className="stat-number">$10,500</div>
                <div className="stat-label">saved this year</div>
              </div>
            </div>

            <button
              type="button"
              className="btn-start-next"
              onClick={() => setIsMonthClosed(false)}
            >
              Start September
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
