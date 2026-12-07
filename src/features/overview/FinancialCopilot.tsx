import { useState } from 'react';
import { PieChart, Scale, ShieldCheck, Users, TrendingUp, type LucideIcon } from 'lucide-react';
import { formatMoney } from '../../utils/formatters.ts';
import { ATO_TAX_CONFIG } from '../../config/atoTaxConfig.ts';
import { calculateHouseholdInsights } from '../../domain/insights.ts';
import type {
  Expense,
  HouseholdCalculationResult,
  PartnerPosition
} from '../../domain/types.ts';

type CopilotTabId = 'structure' | 'tax' | 'runway' | 'equity' | 'wealth';

export interface FinancialCopilotProps {
  data: HouseholdCalculationResult;
  savingsTargetMonthly?: number;
  partners: Array<PartnerPosition | null>;
  expenses: Expense[];
}

export function FinancialCopilot({
  data,
  savingsTargetMonthly = 0,
  partners,
  expenses
}: FinancialCopilotProps) {
  const [activeCopilotTab, setActiveCopilotTab] = useState<CopilotTabId>('structure');

  const current = data?.baseline;
  if (!current) return null;

  const p1 = current.p1;
  const p2 = current.p2;

  const p1Name = partners?.[0]?.name || 'Partner 1';
  const p2Name = partners?.[1]?.name || 'Partner 2';

  const totalSuper = current.totalSuperMonthly || 0;
  const monthlySavingsReserves = savingsTargetMonthly || 0;

  const {
    expenseSummary: {
      fixedMonthly: fixedExpensesVal,
      flexibleMonthly: discretionaryExpensesVal,
      fixedRatio,
      flexibleRatio: discRatio
    },
    p1Bracket,
    p2Bracket,
    runwayMonths,
    equity: { p1EquityPct, p2EquityPct },
    wealth: { netSurplus5Yr, super5YrCompound, total5YrWealth, liquidSharePct, superSharePct }
  } = calculateHouseholdInsights({
    baseline: current,
    expenses,
    savingsTargetMonthly: monthlySavingsReserves
  });

  const p1Usable = p1?.spendableIncomeMonthly || 0;
  const p2Usable = p2?.spendableIncomeMonthly || 0;

  const tabs: Array<{ id: CopilotTabId; label: string; icon: LucideIcon }> = [
    { id: 'structure', label: 'Cashflow Structure', icon: PieChart },
    { id: 'tax', label: 'Tax Efficiency', icon: Scale },
    { id: 'runway', label: 'Runway & Reserves', icon: ShieldCheck },
    { id: 'equity', label: 'Partner Parity', icon: Users },
    { id: 'wealth', label: '5-Yr Wealth', icon: TrendingUp }
  ];

  return (
    <div className="financial-copilot-card">
      <div className="copilot-card-header">
        <div className="copilot-badge-group">
          <span className="copilot-glow-badge">Household Intelligence</span>
        </div>

        {/* Insight Tabs Header */}
        <div className="copilot-tabs-bar" role="tablist" aria-label="Household intelligence views">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeCopilotTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`copilot-tab-btn ${isActive ? 'active' : ''}`}
                onClick={() => setActiveCopilotTab(tab.id)}
              >
                <Icon size={14} aria-hidden="true" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Insight Body 1: Cashflow Structure */}
      {activeCopilotTab === 'structure' && (
        <div className="copilot-insight-body">
          <div className="insight-main-metric">
            <span className="insight-label">Expense Commitment Structure</span>
            <span className="insight-highlight">
              <span className="text-warning font-semibold">{fixedRatio}% Fixed Commitments</span> (
              {formatMoney(fixedExpensesVal)}/mo) ·{' '}
              <span className="text-surplus font-semibold">{discRatio}% Flexible</span> (
              {formatMoney(discretionaryExpensesVal)}/mo)
            </span>
          </div>

          <div className="progress-bar-track copilot-track">
            <div
              className="progress-bar-fill fill-cat-housing"
              style={{ width: `${fixedRatio}%` }}
              title={`Fixed Commitments: ${fixedRatio}%`}
            />
            <div
              className="progress-bar-fill fill-cat-personal"
              style={{ width: `${discRatio}%` }}
              title={`Flexible Outgoings: ${discRatio}%`}
            />
          </div>

          <div className="copilot-narrative-card">
            <p className="copilot-narrative">
              {fixedRatio > 70
                ? `${fixedRatio}% of your household expenses are locked into fixed commitments (Housing, Debt, Insurance). Reducing fixed commitments provides significantly greater buffer relief than trimming small lifestyle expenses.`
                : `Your household structure is agile: only ${fixedRatio}% is committed to non-negotiables, allowing you to absorb unexpected life events with confidence.`}
            </p>
          </div>
        </div>
      )}

      {/* Insight Body 2: Tax Efficiency */}
      {activeCopilotTab === 'tax' && (
        <div className="copilot-insight-body">
          <div className="copilot-tax-grid">
            <div className="partner-tax-card">
              <div className="tax-partner-name">
                {p1Name} · Marginal Rate:{' '}
                <strong className="text-primary">{p1Bracket.rateLabel}</strong>
              </div>
              <div className="tax-threshold-text">
                {p1Bracket.nextThreshold
                  ? `$${Math.round(p1Bracket.distanceToNext).toLocaleString()} buffer below the next tax bracket ($${p1Bracket.nextThreshold.toLocaleString()}/yr).`
                  : `Currently in top ATO tax bracket (${p1Bracket.rateLabel}).`}
              </div>
            </div>

            <div className="partner-tax-card">
              <div className="tax-partner-name">
                {p2Name} · Marginal Rate:{' '}
                <strong className="text-primary">{p2Bracket.rateLabel}</strong>
              </div>
              <div className="tax-threshold-text">
                {p2Bracket.nextThreshold
                  ? `$${Math.round(p2Bracket.distanceToNext).toLocaleString()} buffer below the next tax bracket ($${p2Bracket.nextThreshold.toLocaleString()}/yr).`
                  : `Currently in top ATO tax bracket (${p2Bracket.rateLabel}).`}
              </div>
            </div>
          </div>

          <div className="copilot-narrative-card">
            <p className="copilot-narrative">
              Together you build <strong>{formatMoney(totalSuper * 12)}/yr</strong> in wealth via
              employer super ({ATO_TAX_CONFIG.defaultSuperGuaranteeRate}% SG). Voluntary pre-tax
              salary sacrifice is taxed at{' '}
              {Math.round(ATO_TAX_CONFIG.superConcessionalTaxRate * 100)}% instead of your top
              marginal rate ({p1Bracket.rateLabel} / {p2Bracket.rateLabel}).
            </p>
          </div>
        </div>
      )}

      {/* Insight Body 3: Runway & Reserves */}
      {activeCopilotTab === 'runway' && (
        <div className="copilot-insight-body">
          <div className="insight-main-metric">
            <span className="insight-label">Estimated Emergency Runway</span>
            <span className="insight-highlight text-surplus">
              <strong>
                {monthlySavingsReserves > 0
                  ? `${formatMoney(monthlySavingsReserves)}/mo`
                  : 'Target Not Set'}
              </strong>{' '}
              {monthlySavingsReserves > 0
                ? `(est. ${runwayMonths} months of fixed costs covered)`
                : '— Set a monthly target below'}
            </span>
          </div>

          <div className="copilot-narrative-card">
            <p className="copilot-narrative">
              Allocating a consistent monthly savings buffer protects your fixed commitments (
              {formatMoney(fixedExpensesVal)}/mo) against career pivots, parental leave, or income
              shocks.
            </p>
          </div>
        </div>
      )}

      {/* Insight Body 4: Partner Equity */}
      {activeCopilotTab === 'equity' && (
        <div className="copilot-insight-body">
          <div className="insight-main-metric">
            <span className="insight-label">Post-Tax Spendable Contribution Parity</span>
            <span className="insight-highlight text-primary">
              <strong>
                {p1Name}: {p1EquityPct}%
              </strong>{' '}
              ({formatMoney(p1Usable)}/mo) ·{' '}
              <strong>
                {p2Name}: {p2EquityPct}%
              </strong>{' '}
              ({formatMoney(p2Usable)}/mo)
            </span>
          </div>

          <div className="progress-bar-track copilot-track">
            <div className="progress-bar-fill fill-p1" style={{ width: `${p1EquityPct}%` }} />
            <div className="progress-bar-fill fill-p2" style={{ width: `${p2EquityPct}%` }} />
          </div>

          <div className="copilot-narrative-card">
            <p className="copilot-narrative">
              {p1Name} contributes {p1EquityPct}% and {p2Name} contributes {p2EquityPct}% of your
              total usable income. Shared household expenses are allocated proportionally to
              maintain parity.
            </p>
          </div>
        </div>
      )}

      {/* Insight Body 5: 5-Year Wealth & Super Forecast */}
      {activeCopilotTab === 'wealth' && (
        <div className="copilot-insight-body">
          <div className="insight-main-metric">
            <span className="insight-label">5-Year Household Net Worth Trajectory</span>
            <span className="insight-highlight text-mint">
              <strong>{formatMoney(total5YrWealth)} Est. 5-Yr Accumulated Wealth</strong>
            </span>
          </div>

          <div className="progress-bar-track copilot-track">
            <div
              className="progress-bar-fill fill-retained"
              style={{ width: `${liquidSharePct}%` }}
              title="Liquid Savings Surplus"
            />
            <div
              className="progress-bar-fill fill-cat-housing"
              style={{ width: `${superSharePct}%` }}
              title="Compounded Super Wealth"
            />
          </div>

          <div className="copilot-narrative-card">
            <p className="copilot-narrative">
              Over 5 years, your baseline position generates{' '}
              <strong>{formatMoney(netSurplus5Yr)}</strong> in liquid cash surplus +{' '}
              <strong>{formatMoney(super5YrCompound)}</strong> in compounded Superannuation (at ~6%
              p.a. net growth).
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
