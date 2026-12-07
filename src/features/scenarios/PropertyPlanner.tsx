import { useState, useMemo, type ChangeEvent } from 'react';
import { Building2, ExternalLink, Info, ShieldCheck } from 'lucide-react';
import { GENERAL_INFO_DISCLAIMER } from '../../config/atoTaxConfig.ts';
import {
  APRA_SERVICEABILITY_BUFFER_PERCENT,
  AUSTRALIAN_STATES,
  DEFAULT_UPFRONT_PURCHASE_COSTS,
  FIRST_HOME_GUARANTEE_MAX_LVR_PERCENT,
  STANDARD_LVR_NO_LMI_PERCENT,
  STATE_STAMP_DUTY_CONFIGS
} from '../../config/stampDutyConfig.ts';
import {
  DEPOSIT_PERCENT_PRESETS,
  PROPERTY_PRICE_PRESETS,
  calculatePropertyPurchasePlan
} from '../../domain/propertyPlanner.ts';
import type {
  AustralianState,
  Expense,
  PropertyBuyerType,
  PropertyType
} from '../../domain/types.ts';
import { formatMoney } from '../../utils/formatters.ts';

export interface ApplyPropertyPlanPayload {
  name: string;
  buyerType: PropertyBuyerType;
  monthlyRepayment: number;
  expenseLabel: string;
}

export interface PropertyPlannerProps {
  baselineNetCashflowMonthly: number;
  savingsTargetMonthly: number;
  baselineExpenses: Expense[];
  onApplyScenario: (payload: ApplyPropertyPlanPayload) => void;
}

const BUYER_TYPE_OPTIONS: readonly { id: PropertyBuyerType; label: string }[] = [
  { id: 'first_home', label: 'First Home Buyer' },
  { id: 'owner_occupier', label: 'Owner-Occupier' },
  { id: 'investor', label: 'Investor' }
] as const;

const PROPERTY_TYPE_OPTIONS: readonly { id: PropertyType; label: string }[] = [
  { id: 'established', label: 'Established' },
  { id: 'new_home', label: 'New Home' },
  { id: 'vacant_land', label: 'Vacant Land' }
] as const;

function parseFiniteNonNegative(rawValue: string, fallback: number, max: number): number {
  const num = Number(rawValue);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(0, num));
}

function formatPricePresetLabel(price: number): string {
  if (price >= 1_000_000) {
    const millions = price / 1_000_000;
    return `$${Number.isInteger(millions) ? millions : millions.toFixed(2).replace(/0$/, '')}M`;
  }
  return `$${Math.round(price / 1000)}k`;
}

/**
 * Interactive Australian Property Purchase, Stamp Duty & Borrowing Readiness Planner (FY 2026–27).
 */
export function PropertyPlanner({
  baselineNetCashflowMonthly,
  savingsTargetMonthly,
  baselineExpenses,
  onApplyScenario
}: PropertyPlannerProps) {
  const [state, setState] = useState<AustralianState>('NSW');
  const [buyerType, setBuyerType] = useState<PropertyBuyerType>('first_home');
  const [propertyType, setPropertyType] = useState<PropertyType>('established');
  const [propertyPrice, setPropertyPrice] = useState(850_000);
  const [depositPercent, setDepositPercent] = useState(20);
  const [cashSaved, setCashSaved] = useState(150_000);
  const [interestRatePercent, setInterestRatePercent] = useState(6.25);
  const [loanTermYears, setLoanTermYears] = useState(30);
  const [upfrontPurchaseCosts, setUpfrontPurchaseCosts] = useState(DEFAULT_UPFRONT_PURCHASE_COSTS);
  const [useFirstHomeGuarantee, setUseFirstHomeGuarantee] = useState(false);

  const result = useMemo(
    () =>
      calculatePropertyPurchasePlan({
        state,
        buyerType,
        propertyType,
        propertyPrice,
        depositPercent,
        cashSaved,
        interestRatePercent,
        loanTermYears,
        upfrontPurchaseCosts,
        useFirstHomeGuarantee,
        baselineNetCashflowMonthly,
        savingsTargetMonthly,
        baselineExpenses
      }),
    [
      state,
      buyerType,
      propertyType,
      propertyPrice,
      depositPercent,
      cashSaved,
      interestRatePercent,
      loanTermYears,
      upfrontPurchaseCosts,
      useFirstHomeGuarantee,
      baselineNetCashflowMonthly,
      savingsTargetMonthly,
      baselineExpenses
    ]
  );

  const stateConfig = STATE_STAMP_DUTY_CONFIGS[state];
  const roundedRepayment = Math.round(result.monthlyRepayment);
  const roundedApraRepayment = Math.round(result.apraStressedMonthlyRepayment);
  const canToggleFhg =
    buyerType === 'first_home' &&
    result.lvrPercent > STANDARD_LVR_NO_LMI_PERCENT &&
    !result.exceedsMaxLvr;
  const canApply = propertyPrice > 0 && roundedRepayment > 0;

  const dutySubLabel =
    result.stampDuty.isFullExemption
      ? `Exempt · Saves ${formatMoney(result.stampDuty.concessionSavings)}`
      : result.stampDuty.concessionSavings > 0
        ? `Saves ${formatMoney(result.stampDuty.concessionSavings)}`
        : `${result.stampDuty.effectiveDutyRatePercent.toFixed(2)}% of price`;

  const loanSubLabel = result.lmiWaived
    ? `${result.lvrPercent.toFixed(1)}% LVR · LMI waived (FHG)`
    : result.estimatedLmi > 0
      ? `${result.lvrPercent.toFixed(1)}% LVR · +${formatMoney(result.estimatedLmi)} LMI`
      : `${result.lvrPercent.toFixed(1)}% LVR · No LMI`;

  const handleDepositChange = (e: ChangeEvent<HTMLInputElement>) => {
    setDepositPercent(parseFiniteNonNegative(e.target.value, 0, 100));
  };

  return (
    <section
      className="property-planner-card"
      aria-label="Australian Property Purchase & Stamp Duty Planner"
    >
      <div className="property-planner-header">
        <div className="property-title-group">
          <Building2 size={16} className="text-primary inline-icon" aria-hidden="true" />
          <div>
            <h3 className="property-planner-title">Property Purchase &amp; Stamp Duty Planner</h3>
            <p className="property-planner-subtitle">
              Calculate FY 2026–27 stamp duty, FHB concessions, deposit readiness &amp; APRA +
              {APRA_SERVICEABILITY_BUFFER_PERCENT.toFixed(0)}% buffer across all 8 states.
            </p>
          </div>
        </div>
        <span className="property-state-badge">
          {state} · {stateConfig.effectiveLabel.split(' (')[0]}
        </span>
      </div>

      {/* State & Territory Selector */}
      <div className="property-control-block">
        <span className="property-control-label">State / Territory</span>
        <div
          className="property-pill-group property-state-grid"
          role="group"
          aria-label="State or territory"
        >
          {AUSTRALIAN_STATES.map((code) => {
            const isSelected = state === code;
            return (
              <button
                key={code}
                type="button"
                className={`property-pill-btn ${isSelected ? 'active' : ''}`}
                aria-pressed={isSelected}
                onClick={() => setState(code)}
              >
                {code}
              </button>
            );
          })}
        </div>
      </div>

      {/* Buyer Profile & Property Type */}
      <div className="property-toggles-row">
        <div className="property-control-block">
          <span className="property-control-label">Buyer Profile</span>
          <div
            className="property-pill-group property-segmented-3"
            role="group"
            aria-label="Buyer profile"
          >
            {BUYER_TYPE_OPTIONS.map((opt) => {
              const isSelected = buyerType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`property-pill-btn ${isSelected ? 'active' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => setBuyerType(opt.id)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="property-control-block">
          <span className="property-control-label">Property Type</span>
          <div
            className="property-pill-group property-segmented-3"
            role="group"
            aria-label="Property type"
          >
            {PROPERTY_TYPE_OPTIONS.map((opt) => {
              const isSelected = propertyType === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className={`property-pill-btn ${isSelected ? 'active' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => setPropertyType(opt.id)}
                >
                  {opt.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Quick Presets */}
      <div className="property-presets-row">
        <div className="property-control-block">
          <span className="property-control-label">Quick Price</span>
          <div
            className="property-pill-group property-price-grid"
            role="group"
            aria-label="Property price presets"
          >
            {PROPERTY_PRICE_PRESETS.map((preset) => {
              const isSelected = propertyPrice === preset;
              return (
                <button
                  key={preset}
                  type="button"
                  className={`property-pill-btn ${isSelected ? 'active' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => setPropertyPrice(preset)}
                >
                  {formatPricePresetLabel(preset)}
                </button>
              );
            })}
          </div>
        </div>

        <div className="property-control-block">
          <span className="property-control-label">Deposit %</span>
          <div
            className="property-pill-group property-deposit-grid"
            role="group"
            aria-label="Deposit percentage presets"
          >
            {DEPOSIT_PERCENT_PRESETS.map((pct) => {
              const isSelected = Math.abs(depositPercent - pct) < 0.01;
              return (
                <button
                  key={pct}
                  type="button"
                  className={`property-pill-btn ${isSelected ? 'active' : ''}`}
                  aria-pressed={isSelected}
                  onClick={() => setDepositPercent(pct)}
                >
                  {pct}%
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Numeric Parameters Grid */}
      <div className="property-inputs-grid">
        <label className="property-field">
          <span className="property-field-label">Purchase Price</span>
          <div className="property-input-wrap">
            <span className="property-input-prefix" aria-hidden="true">
              $
            </span>
            <input
              type="number"
              min="0"
              max="100000000"
              step="10000"
              aria-label="Property purchase price"
              className="property-number-input has-prefix"
              value={propertyPrice}
              onChange={(e) =>
                setPropertyPrice(parseFiniteNonNegative(e.target.value, 0, 100_000_000))
              }
            />
          </div>
        </label>

        <label className="property-field">
          <span className="property-field-label">
            Deposit ({formatMoney(result.depositAmount)})
          </span>
          <div className="property-input-wrap">
            <input
              type="number"
              min="0"
              max="100"
              step="1"
              aria-label="Deposit percentage"
              className="property-number-input has-suffix"
              value={depositPercent}
              onChange={handleDepositChange}
            />
            <span className="property-input-suffix" aria-hidden="true">
              %
            </span>
          </div>
        </label>

        <label className="property-field">
          <span className="property-field-label">Cash Saved</span>
          <div className="property-input-wrap">
            <span className="property-input-prefix" aria-hidden="true">
              $
            </span>
            <input
              type="number"
              min="0"
              max="100000000"
              step="5000"
              aria-label="Cash saved for purchase"
              className="property-number-input has-prefix"
              value={cashSaved}
              onChange={(e) =>
                setCashSaved(parseFiniteNonNegative(e.target.value, 0, 100_000_000))
              }
            />
          </div>
        </label>

        <label className="property-field">
          <span className="property-field-label">Interest Rate</span>
          <div className="property-input-wrap">
            <input
              type="number"
              min="0"
              max="30"
              step="0.05"
              aria-label="Property loan interest rate"
              className="property-number-input has-suffix"
              value={interestRatePercent}
              onChange={(e) =>
                setInterestRatePercent(parseFiniteNonNegative(e.target.value, 0, 30))
              }
            />
            <span className="property-input-suffix" aria-hidden="true">
              % p.a.
            </span>
          </div>
        </label>

        <label className="property-field">
          <span className="property-field-label">Loan Term</span>
          <div className="property-input-wrap">
            <input
              type="number"
              min="1"
              max="50"
              step="1"
              aria-label="Property loan term years"
              className="property-number-input has-suffix"
              value={loanTermYears}
              onChange={(e) =>
                setLoanTermYears(Math.max(1, parseFiniteNonNegative(e.target.value, 1, 50)))
              }
            />
            <span className="property-input-suffix" aria-hidden="true">
              yrs
            </span>
          </div>
        </label>

        <label className="property-field">
          <span className="property-field-label">Legal &amp; Gov Fees</span>
          <div className="property-input-wrap">
            <span className="property-input-prefix" aria-hidden="true">
              $
            </span>
            <input
              type="number"
              min="0"
              max="10000000"
              step="250"
              aria-label="Legal and upfront purchase costs"
              className="property-number-input has-prefix"
              value={upfrontPurchaseCosts}
              onChange={(e) =>
                setUpfrontPurchaseCosts(parseFiniteNonNegative(e.target.value, 0, 10_000_000))
              }
            />
          </div>
        </label>
      </div>

      {/* First Home Guarantee (LMI Waiver) Conditional Toggle */}
      {canToggleFhg && (
        <div className="property-fhg-row">
          <div className="property-fhg-copy">
            <ShieldCheck size={15} className="text-primary inline-icon" aria-hidden="true" />
            <span>
              <strong>First Home Guarantee (LMI Waiver)</strong> — waives indicative LMI up to{' '}
              {FIRST_HOME_GUARANTEE_MAX_LVR_PERCENT}% LVR for eligible first home buyers.
            </span>
          </div>
          <button
            type="button"
            className={`property-pill-btn ${useFirstHomeGuarantee ? 'active' : ''}`}
            aria-pressed={useFirstHomeGuarantee}
            onClick={() => setUseFirstHomeGuarantee((prev) => !prev)}
          >
            {useFirstHomeGuarantee ? 'Applied (LMI $0)' : 'Apply Waiver'}
          </button>
        </div>
      )}

      {/* Live 4-Card Metrics Grid */}
      <div className="property-metrics-grid">
        <div className="property-metric-box">
          <span className="property-metric-label">Stamp Duty ({state})</span>
          <span
            className={`property-metric-value ${
              result.stampDuty.isFullExemption ? 'property-metric-mint' : ''
            }`}
          >
            {formatMoney(result.stampDuty.dutyPayable)}
          </span>
          <span className="property-metric-sub">{dutySubLabel}</span>
        </div>

        <div className="property-metric-box">
          <span className="property-metric-label">Total Upfront Cash</span>
          <span className="property-metric-value">
            {formatMoney(result.totalUpfrontCashNeeded)}
          </span>
          <span className="property-metric-sub">Deposit + Duty + Fees</span>
        </div>

        <div className="property-metric-box">
          <span className="property-metric-label">Loan &amp; LVR</span>
          <span className="property-metric-value">{formatMoney(result.totalLoanAmount)}</span>
          <span className="property-metric-sub">{loanSubLabel}</span>
        </div>

        <div className="property-metric-box">
          <span className="property-metric-label">Monthly Repayment</span>
          <span className="property-metric-value">{formatMoney(roundedRepayment)}/mo</span>
          <span className="property-metric-sub">
            APRA +{APRA_SERVICEABILITY_BUFFER_PERCENT.toFixed(0)}%: {formatMoney(roundedApraRepayment)}/mo
          </span>
        </div>
      </div>

      {/* Scheme / Concession Tag */}
      <div className="property-concession-meta">
        <span>{result.stampDuty.concessionLabel}</span>
        <a
          href={result.stampDuty.sourceUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="property-source-link"
        >
          Verify on {result.stampDuty.revenueOfficeName}{' '}
          <ExternalLink className="icon-xs inline-icon" aria-hidden="true" />
        </a>
      </div>

      {result.stampDuty.informationalNote && (
        <div className="property-info-note">
          <Info size={14} className="text-info inline-icon" aria-hidden="true" />
          <span>{result.stampDuty.informationalNote}</span>
        </div>
      )}

      {result.exceedsMaxLvr && (
        <div className="property-banner property-banner-shortfall">
          LVR is {result.lvrPercent.toFixed(1)}% (above standard{' '}
          {FIRST_HOME_GUARANTEE_MAX_LVR_PERCENT}% lending caps). Increase deposit to at least{' '}
          {100 - FIRST_HOME_GUARANTEE_MAX_LVR_PERCENT}% to qualify for standard or First Home
          Guarantee lending.
        </div>
      )}

      {/* Status Banner 1: Upfront Cash Readiness */}
      <div
        className={`property-banner ${
          result.cashGap === 0 ? 'property-banner-ok' : 'property-banner-shortfall'
        }`}
      >
        {result.cashGap === 0 ? (
          <span>
            Cash ready — {formatMoney(result.cashBufferRemaining)} settlement buffer remaining after
            deposit, stamp duty &amp; fees.
          </span>
        ) : (
          <span>
            Upfront cash gap: {formatMoney(result.cashGap)} needed (
            {result.monthsToSaveGap !== null
              ? `~${result.monthsToSaveGap} mo to save at current ${formatMoney(Math.round(baselineNetCashflowMonthly))}/mo surplus`
              : 'increase monthly surplus to project timeline'}
            ).
          </span>
        )}
      </div>

      {/* Status Banner 2: Household Cashflow Impact */}
      <div
        className={`property-banner ${
          result.clearsSavingsTarget ? 'property-banner-ok' : 'property-banner-shortfall'
        }`}
      >
        {result.clearsSavingsTarget ? (
          <span>
            Post-purchase leftover {formatMoney(Math.round(result.projectedNetCashflowMonthly))}/mo
            clears {formatMoney(savingsTargetMonthly)}/mo target (
            {buyerType === 'investor'
              ? 'adds investment loan on top of existing housing'
              : `replaces ${formatMoney(Math.round(result.replacedHousingMonthly))}/mo rent/mortgage`}
            ).
          </span>
        ) : (
          <span>
            Post-purchase leftover {formatMoney(Math.round(result.projectedNetCashflowMonthly))}/mo
            is {formatMoney(Math.round(result.shortfallMonthly))}/mo short of{' '}
            {formatMoney(savingsTargetMonthly)}/mo target (
            {buyerType === 'investor'
              ? 'adds investment loan on top of existing housing'
              : `replaces ${formatMoney(Math.round(result.replacedHousingMonthly))}/mo rent/mortgage`}
            ).
          </span>
        )}
      </div>

      <button
        type="button"
        className="btn btn-primary property-apply-btn"
        disabled={!canApply}
        onClick={() =>
          onApplyScenario({
            name: `${state} ${formatMoney(propertyPrice)} (${depositPercent}% dep)`,
            buyerType,
            monthlyRepayment: roundedRepayment,
            expenseLabel: `${state} ${buyerType === 'investor' ? 'Investment' : 'Home'} Loan (${formatMoney(Math.round(result.totalLoanAmount))})`
          })
        }
      >
        Apply Purchase as What-If Scenario
      </button>

      <p className="compliance-estimate-note" role="note">
        {GENERAL_INFO_DISCLAIMER}
      </p>
    </section>
  );
}
