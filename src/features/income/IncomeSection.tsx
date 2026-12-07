import { lazy, Suspense, useState } from 'react';
import { User, Plus, Trash2, Lock } from 'lucide-react';
import { formatMoney } from '../../utils/formatters.ts';
import { ATO_TAX_CONFIG, GENERAL_INFO_DISCLAIMER } from '../../config/atoTaxConfig.ts';
import { Tooltip } from '../../ui/Tooltip.tsx';
import { ErrorBoundary } from '../../ui/ErrorBoundary.tsx';
import { SuperOptimizer } from './SuperOptimizer.tsx';
import type { ExtraIncome, HouseholdCalculationResult, Partner } from '../../domain/types.ts';

const PartnerTaxBarChart = lazy(() =>
  import('./PartnerTaxBarChart.tsx').then((m) => ({ default: m.PartnerTaxBarChart }))
);

export type IncomeSubView = 'salaries' | 'super';

export interface IncomeSectionProps {
  partners: Partner[];
  onUpdatePartner: (updatedPartners: Partner[]) => void;
  calculatedData: HouseholdCalculationResult;
  activeSubView?: IncomeSubView;
  onSubViewChange?: (view: IncomeSubView) => void;
}

function parseNonNegativeFinite(rawValue: string): number {
  const num = Number(rawValue);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

export function IncomeSection({
  partners,
  onUpdatePartner,
  calculatedData,
  activeSubView,
  onSubViewChange
}: IncomeSectionProps) {
  const [internalSubView, setInternalSubView] = useState<IncomeSubView>('salaries');
  const currentView = activeSubView ?? internalSubView;
  const setCurrentView = (next: IncomeSubView) => {
    setInternalSubView(next);
    onSubViewChange?.(next);
  };
  const p1Calc = calculatedData?.baseline?.p1;
  const p2Calc = calculatedData?.baseline?.p2;

  const handlePartnerChange = <K extends keyof Partner>(
    partnerIndex: number,
    field: K,
    value: Partner[K]
  ) => {
    const updated = [...partners];
    updated[partnerIndex] = {
      ...updated[partnerIndex],
      [field]: value
    };
    onUpdatePartner(updated);
  };

  const handleAddExtraIncome = (partnerIndex: number) => {
    const updated = [...partners];
    const targetPartner = updated[partnerIndex];
    const newExtra: ExtraIncome = {
      id: `extra_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: 'Dividend / Rental Income',
      amount: 500,
      frequency: 'monthly'
    };
    updated[partnerIndex] = {
      ...targetPartner,
      extraIncomes: [...(targetPartner.extraIncomes || []), newExtra]
    };
    onUpdatePartner(updated);
  };

  const handleUpdateExtraIncome = <K extends keyof ExtraIncome>(
    partnerIndex: number,
    extraId: string,
    field: K,
    value: ExtraIncome[K]
  ) => {
    const updated = [...partners];
    const targetPartner = updated[partnerIndex];
    const extras = (targetPartner.extraIncomes || []).map((item) => {
      if (item.id === extraId) {
        return { ...item, [field]: value };
      }
      return item;
    });
    updated[partnerIndex] = {
      ...targetPartner,
      extraIncomes: extras
    };
    onUpdatePartner(updated);
  };

  const handleRemoveExtraIncome = (partnerIndex: number, extraId: string) => {
    const updated = [...partners];
    const targetPartner = updated[partnerIndex];
    updated[partnerIndex] = {
      ...targetPartner,
      extraIncomes: (targetPartner.extraIncomes || []).filter((item) => item.id !== extraId)
    };
    onUpdatePartner(updated);
  };

  const handleApplySacrifice = (partnerIndex: number, monthlyAmount: number) => {
    const updated = [...partners];
    if (!updated[partnerIndex]) return;
    const safeMonthly = Number.isFinite(monthlyAmount) ? Math.max(0, monthlyAmount) : 0;
    updated[partnerIndex] = {
      ...updated[partnerIndex],
      salarySacrificeAmount: safeMonthly,
      salarySacrificeFrequency: 'monthly'
    };
    onUpdatePartner(updated);
  };

  return (
    <section className="section-panel">
      <div className="section-header">
        <div>
          <h2 className="section-title">
            <User className="icon-md text-primary inline-icon" aria-hidden="true" /> Partner Incomes &amp; ATO Tax Picture
          </h2>
          <p className="app-subtitle">
            Enter each partner&apos;s gross salary, super guarantee, and extra income. ATO income
            tax &amp; Medicare levy are calculated automatically.
          </p>
        </div>
      </div>

      {/* Focused 2-View Income Switcher */}
      <div className="cockpit-tool-switcher" role="tablist" aria-label="Income views">
        <button
          type="button"
          role="tab"
          aria-selected={currentView === 'salaries'}
          className={`cockpit-switch-btn${currentView === 'salaries' ? ' active' : ''}`}
          onClick={() => setCurrentView('salaries')}
        >
          Salaries &amp; Tax
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={currentView === 'super'}
          className={`cockpit-switch-btn${currentView === 'super' ? ' active' : ''}`}
          onClick={() => setCurrentView('super')}
        >
          Super Estimator
        </button>
      </div>

      {currentView === 'salaries' && (
        <>
          <div className="partners-grid">
        {partners.map((partner, index) => {
          const calc = index === 0 ? p1Calc : p2Calc;
          const glowClass = index === 0 ? 'metric-card-primary' : 'metric-card-warning';
          const partnerDisplayName = partner.name || `Partner ${index + 1}`;

          return (
            <div key={partner.id || index} className={`partner-card ${glowClass}`}>
              {/* Partner Header */}
              <div className="partner-header">
                <span
                  className={`partner-avatar ${index === 0 ? 'avatar-p1' : 'avatar-p2'}`}
                  aria-hidden="true"
                >
                  {partner.initials || `P${index + 1}`}
                </span>
                <input
                  type="text"
                  className="partner-title-input"
                  aria-label={`Partner ${index + 1} name`}
                  value={partner.name}
                  onChange={(e) => handlePartnerChange(index, 'name', e.target.value)}
                  placeholder={`Partner ${index + 1}`}
                />
              </div>

              {/* Primary Salary Input */}
              <div className="form-group">
                <label className="form-label">Primary Gross Salary (excluding super)</label>
                <div className="form-input-row">
                  <div className="input-prefix-wrapper flex-2">
                    <span className="input-prefix" aria-hidden="true">
                      $
                    </span>
                    <input
                      type="number"
                      min="0"
                      step="1000"
                      className="input-field"
                      aria-label={`${partnerDisplayName} primary gross salary`}
                      value={partner.salary}
                      onChange={(e) =>
                        handlePartnerChange(index, 'salary', parseNonNegativeFinite(e.target.value))
                      }
                      placeholder="0"
                    />
                  </div>
                  <select
                    className="select-field flex-1"
                    aria-label={`${partnerDisplayName} salary frequency`}
                    value={partner.salaryFrequency || 'annual'}
                    onChange={(e) => handlePartnerChange(index, 'salaryFrequency', e.target.value)}
                  >
                    <option value="annual">per year</option>
                    <option value="monthly">per month</option>
                    <option value="fortnightly">per fortnight</option>
                    <option value="weekly">per week</option>
                  </select>
                </div>
              </div>

              {/* Superannuation Setup */}
              <div className="super-config-box">
                <div className="super-header">
                  <span className="form-label">
                    <Lock className="icon-xs inline-icon text-info" aria-hidden="true" /> Super Guarantee
                  </span>
                  <div
                    className="super-pill-toggle"
                    role="group"
                    aria-label={`${partnerDisplayName} super guarantee mode`}
                  >
                    <button
                      type="button"
                      className={`pill-option ${partner.superMode !== 'fixed' ? 'active' : ''}`}
                      aria-pressed={partner.superMode !== 'fixed'}
                      onClick={() => handlePartnerChange(index, 'superMode', 'rate')}
                    >
                      Rate (%)
                    </button>
                    <button
                      type="button"
                      className={`pill-option ${partner.superMode === 'fixed' ? 'active' : ''}`}
                      aria-pressed={partner.superMode === 'fixed'}
                      onClick={() => handlePartnerChange(index, 'superMode', 'fixed')}
                    >
                      Fixed ($)
                    </button>
                  </div>
                </div>

                {partner.superMode === 'fixed' ? (
                  <div className="form-input-row">
                    <div className="input-prefix-wrapper flex-2">
                      <span className="input-prefix" aria-hidden="true">
                        $
                      </span>
                      <input
                        type="number"
                        min="0"
                        className="input-field"
                        aria-label={`${partnerDisplayName} fixed super amount`}
                        value={partner.superFixedAmount || 0}
                        onChange={(e) =>
                          handlePartnerChange(
                            index,
                            'superFixedAmount',
                            parseNonNegativeFinite(e.target.value)
                          )
                        }
                      />
                    </div>
                    <select
                      className="select-field flex-1"
                      aria-label={`${partnerDisplayName} fixed super frequency`}
                      value={partner.superFixedFrequency || 'annual'}
                      onChange={(e) =>
                        handlePartnerChange(index, 'superFixedFrequency', e.target.value)
                      }
                    >
                      <option value="annual">per year</option>
                      <option value="monthly">per month</option>
                    </select>
                  </div>
                ) : (
                  <div className="super-rate-row">
                    <div className="input-prefix-wrapper flex-1">
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="100"
                        className="input-field"
                        aria-label={`${partnerDisplayName} super guarantee rate percent`}
                        value={partner.superRate || ATO_TAX_CONFIG.defaultSuperGuaranteeRate}
                        onChange={(e) =>
                          handlePartnerChange(
                            index,
                            'superRate',
                            parseNonNegativeFinite(e.target.value)
                          )
                        }
                      />
                      <span className="input-suffix" aria-hidden="true">
                        %
                      </span>
                    </div>
                    <span className="super-calc-badge">
                      = {formatMoney(calc?.superMonthly || 0)} /mo wealth
                    </span>
                  </div>
                )}
              </div>

              {/* Extra Incomes Section */}
              <div className="extra-incomes-section">
                <div className="extra-incomes-header">
                  <span className="form-label">Extra Incomes (Rental, Dividends)</span>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => handleAddExtraIncome(index)}
                  >
                    <Plus className="icon-xs inline-icon" aria-hidden="true" /> Add Line
                  </button>
                </div>

                {partner.extraIncomes && partner.extraIncomes.length > 0 ? (
                  <div className="extra-incomes-cards-list">
                    {partner.extraIncomes.map((extra) => (
                      <div key={extra.id} className="extra-income-item-card">
                        <div className="extra-income-top">
                          <input
                            type="text"
                            className="input-field extra-label-input"
                            aria-label={`${partnerDisplayName} extra income label`}
                            value={extra.label}
                            onChange={(e) =>
                              handleUpdateExtraIncome(index, extra.id, 'label', e.target.value)
                            }
                            placeholder="Income source label"
                          />
                          <button
                            type="button"
                            className="btn-icon-danger"
                            onClick={() => handleRemoveExtraIncome(index, extra.id)}
                            title="Remove extra income line"
                            aria-label={`Remove ${extra.label || 'extra income'} line`}
                          >
                            <Trash2 className="icon-xs" aria-hidden="true" />
                          </button>
                        </div>

                        <div className="extra-income-bottom">
                          <div className="input-prefix-wrapper flex-2">
                            <span className="input-prefix" aria-hidden="true">
                              $
                            </span>
                            <input
                              type="number"
                              min="0"
                              className="input-field"
                              aria-label={`${partnerDisplayName} ${extra.label || 'extra income'} amount`}
                              value={extra.amount}
                              onChange={(e) =>
                                handleUpdateExtraIncome(
                                  index,
                                  extra.id,
                                  'amount',
                                  parseNonNegativeFinite(e.target.value)
                                )
                              }
                            />
                          </div>
                          <select
                            className="select-field flex-1"
                            aria-label={`${partnerDisplayName} ${extra.label || 'extra income'} frequency`}
                            value={extra.frequency}
                            onChange={(e) =>
                              handleUpdateExtraIncome(index, extra.id, 'frequency', e.target.value)
                            }
                          >
                            <option value="monthly">/ mo</option>
                            <option value="annual">/ yr</option>
                            <option value="fortnightly">/ fortnight</option>
                            <option value="weekly">/ wk</option>
                          </select>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="no-extra-incomes">
                    No extra incomes. Click &quot;+ Add Line&quot; for rental, side business, or
                    dividend income.
                  </div>
                )}
              </div>

              {/* Pre-Tax Salary Sacrifice & Deductions Box */}
              <div className="super-config-box">
                <div className="super-header">
                  <span className="form-label">Pre-Tax Salary Sacrifice &amp; Deductions</span>
                </div>

                <div className="form-group" style={{ marginBottom: '0.6rem' }}>
                  <span
                    className="text-xs text-muted"
                    style={{ display: 'block', marginBottom: '0.25rem' }}
                  >
                    Salary Sacrifice to Super (Pre-tax contribution):
                  </span>
                  <div className="form-input-row">
                    <div className="input-prefix-wrapper flex-2">
                      <span className="input-prefix" aria-hidden="true">
                        $
                      </span>
                      <input
                        type="number"
                        min="0"
                        className="input-field"
                        aria-label={`${partnerDisplayName} salary sacrifice amount`}
                        value={partner.salarySacrificeAmount || ''}
                        onChange={(e) =>
                          handlePartnerChange(
                            index,
                            'salarySacrificeAmount',
                            parseNonNegativeFinite(e.target.value)
                          )
                        }
                        placeholder="0"
                      />
                    </div>
                    <select
                      className="select-field flex-1"
                      aria-label={`${partnerDisplayName} salary sacrifice frequency`}
                      value={partner.salarySacrificeFrequency || 'monthly'}
                      onChange={(e) =>
                        handlePartnerChange(index, 'salarySacrificeFrequency', e.target.value)
                      }
                    >
                      <option value="monthly">per month</option>
                      <option value="annual">per year</option>
                    </select>
                  </div>
                </div>

                <div className="form-group" style={{ marginBottom: '0.25rem' }}>
                  <span
                    className="text-xs text-muted"
                    style={{ display: 'block', marginBottom: '0.25rem' }}
                  >
                    Work Tax Deductions (Annual claimable outgoings):
                  </span>
                  <div className="input-prefix-wrapper">
                    <span className="input-prefix" aria-hidden="true">
                      $
                    </span>
                    <input
                      type="number"
                      min="0"
                      className="input-field"
                      aria-label={`${partnerDisplayName} annual work tax deductions`}
                      value={partner.taxDeductionsAnnual || ''}
                      onChange={(e) =>
                        handlePartnerChange(
                          index,
                          'taxDeductionsAnnual',
                          parseNonNegativeFinite(e.target.value)
                        )
                      }
                      placeholder="0 (e.g. WFH, courses, memberships)"
                    />
                    <span className="input-suffix" aria-hidden="true">
                      /yr
                    </span>
                  </div>
                </div>
              </div>

              {/* ATO HECS/HELP Student Debt Toggle */}
              <div
                className={`super-config-box ${
                  partner.hasHecsHelpDebt ? 'super-config-box-hecs-active' : ''
                }`}
              >
                <div className="super-header">
                  <span className="form-label">ATO HECS / HELP Student Loan Debt</span>
                  <div className="super-pill-toggle">
                    <button
                      type="button"
                      className={`pill-option ${partner.hasHecsHelpDebt ? 'active' : ''}`}
                      aria-pressed={partner.hasHecsHelpDebt}
                      onClick={() =>
                        handlePartnerChange(index, 'hasHecsHelpDebt', !partner.hasHecsHelpDebt)
                      }
                    >
                      {partner.hasHecsHelpDebt ? 'HECS ACTIVE' : 'NO HECS'}
                    </button>
                  </div>
                </div>
                {partner.hasHecsHelpDebt && calc && (
                  <div className="text-xs text-warning" style={{ marginTop: '0.35rem', fontWeight: 600 }}>
                    {calc.hecsRepaymentAnnual > 0
                      ? `Compulsory Repayment: ${calc.hecsRatePercent?.toFixed(1)}% effective (-${formatMoney(calc.hecsRepaymentMonthly)} /mo)`
                      : `At or below $${(ATO_TAX_CONFIG.hecsHelpBrackets[0]?.max ?? 0).toLocaleString()} threshold · $0 compulsory repayment`}
                  </div>
                )}
              </div>

              {/* Partner Take-Home Pay Breakdown Card */}
              {calc &&
                (() => {
                  const grossVal = calc.taxableIncomeMonthly || 1;
                  const taxPct = Math.min(
                    100,
                    Math.max(0, Math.round((calc.totalTaxMonthly / grossVal) * 100))
                  );
                  const takeHomePct = Math.max(0, 100 - taxPct);

                  return (
                    <div className="partner-calc-summary">
                      <div className="summary-row">
                        <span className="summary-label">Gross Income:</span>
                        <span className="summary-value">
                          {formatMoney(
                            (calc.primarySalaryMonthly || 0) + (calc.extraIncomesMonthly || 0)
                          )}{' '}
                          /mo
                        </span>
                      </div>

                      {calc.salarySacrificeMonthly > 0 && (
                        <div className="summary-row text-info">
                          <span className="summary-label">Salary Sacrifice Super:</span>
                          <span className="summary-value">
                            -{formatMoney(calc.salarySacrificeMonthly)} /mo
                          </span>
                        </div>
                      )}

                      {/* Visual Ratio Progress Bar */}
                      <div className="partner-tax-bar">
                        <div className="tax-bar-labels">
                          <span className="text-warning">Tax &amp; Deductions ({taxPct}%)</span>
                          <span className="text-surplus">Take-Home ({takeHomePct}%)</span>
                        </div>
                        <div className="progress-bar-track compact-track">
                          <div
                            className="progress-bar-fill fill-expenses"
                            style={{ width: `${taxPct}%` }}
                            title={`Tax & Deductions: ${taxPct}%`}
                          />
                          <div
                            className="progress-bar-fill fill-retained"
                            style={{ width: `${takeHomePct}%` }}
                            title={`Take-Home Cash: ${takeHomePct}%`}
                          />
                        </div>
                      </div>

                      <div className="summary-row text-muted-row">
                        <span className="summary-label">
                          Estimated ATO Tax &amp; Medicare:{' '}
                          <Tooltip
                            text={`${ATO_TAX_CONFIG.financialYearLabel} & ${(ATO_TAX_CONFIG.medicareLevyRate * 100).toFixed(0)}% Medicare Levy based on $${Math.round(calc.taxableIncomeAnnual).toLocaleString()}/yr net taxable income`}
                          />
                        </span>
                        <span className="summary-value text-warning">
                          -{formatMoney(calc.totalTaxMonthly)} /mo
                        </span>
                      </div>

                      {calc.hasHecsHelpDebt && calc.hecsRepaymentMonthly > 0 && (
                        <div className="summary-row text-muted-row">
                          <span className="summary-label">
                            HECS / HELP Compulsory:{' '}
                            <Tooltip
                              text={`Marginal ATO HELP compulsory repayment (${calc.hecsRatePercent?.toFixed(1)}% effective) under ${ATO_TAX_CONFIG.financialYearLabel}`}
                            />
                          </span>
                          <span className="summary-value text-warning">
                            -{formatMoney(calc.hecsRepaymentMonthly)} /mo
                          </span>
                        </div>
                      )}

                      <div className="summary-row summary-usable-row">
                        <span className="summary-label-highlight">Take-Home Pay:</span>
                        <span className="summary-value-highlight text-surplus">
                          {formatMoney(calc.spendableIncomeMonthly)} /mo
                        </span>
                      </div>
                      <div className="summary-annual-sub">
                        ({formatMoney(calc.spendableIncomeAnnual)} / year spendable post-tax)
                      </div>
                    </div>
                  );
                })()}
            </div>
          );
        })}
      </div>

          {/* Interactive Partner Comparison Stacked Bar Chart */}
          <ErrorBoundary variant="widget" title="Chart unavailable">
            <Suspense
              fallback={<div className="donut-chart-placeholder">Loading tax chart...</div>}
            >
              <PartnerTaxBarChart calculatedData={calculatedData} />
            </Suspense>
          </ErrorBoundary>

          <p className="compliance-estimate-note" role="note">
            {GENERAL_INFO_DISCLAIMER}
          </p>
        </>
      )}

      {/* Superannuation Salary Sacrifice Estimator */}
      {currentView === 'super' && (
        <SuperOptimizer partners={partners} onApplySacrifice={handleApplySacrifice} />
      )}
    </section>
  );
}
