import { useState, useMemo, useRef, useEffect, type ChangeEvent } from 'react';
import { TrendingUp, AlertTriangle, Info } from 'lucide-react';
import { ATO_TAX_CONFIG, GENERAL_INFO_DISCLAIMER } from '../../config/atoTaxConfig.ts';
import { annualiseAmount, deannualiseToMonthly } from '../../domain/calculator.ts';
import {
  SUPER_SACRIFICE_PRESET_AMOUNTS,
  calculateSuperSacrificeOptimization
} from '../../domain/superOptimizer.ts';
import { formatMoney } from '../../utils/formatters.ts';
import type { Partner } from '../../domain/types.ts';

export interface SuperOptimizerProps {
  partners: Partner[];
  onApplySacrifice: (partnerIndex: number, monthlyAmount: number) => void;
}

function getPartnerCurrentSacrificeMonthly(partner: Partner | undefined): number {
  if (!partner) return 0;
  return Math.round(
    deannualiseToMonthly(
      annualiseAmount(partner.salarySacrificeAmount || 0, partner.salarySacrificeFrequency || 'monthly')
    )
  );
}

/**
 * Interactive FY 2026-27 Superannuation Salary Sacrifice Optimizer against the $32,500 concessional cap.
 */
export function SuperOptimizer({ partners, onApplySacrifice }: SuperOptimizerProps) {
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [proposedMonthly, setProposedMonthly] = useState<number>(() =>
    getPartnerCurrentSacrificeMonthly(partners?.[0])
  );
  const [justApplied, setJustApplied] = useState(false);
  const applyTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (applyTimerRef.current) {
        clearTimeout(applyTimerRef.current);
      }
    };
  }, []);

  const clearAppliedFeedback = () => {
    if (applyTimerRef.current) {
      clearTimeout(applyTimerRef.current);
      applyTimerRef.current = null;
    }
    setJustApplied(false);
  };

  const safePartners = Array.isArray(partners) ? partners : [];
  const activeIndex =
    safePartners.length > 0 ? Math.min(selectedIndex, safePartners.length - 1) : 0;
  const activePartner = safePartners[activeIndex];

  const sim = useMemo(
    () =>
      calculateSuperSacrificeOptimization({
        partner: activePartner,
        proposedSacrificeMonthly: proposedMonthly
      }),
    [activePartner, proposedMonthly]
  );

  if (!activePartner) return null;

  const handleSelectPartner = (idx: number) => {
    setSelectedIndex(idx);
    clearAppliedFeedback();
    setProposedMonthly(getPartnerCurrentSacrificeMonthly(safePartners[idx]));
  };

  const handleNumberChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = Number(e.target.value);
    const next = Number.isFinite(raw) ? Math.min(100000, Math.max(0, Math.round(raw))) : 0;
    clearAppliedFeedback();
    setProposedMonthly(next);
  };

  const handleSliderChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = Number(e.target.value);
    if (Number.isFinite(raw)) {
      clearAppliedFeedback();
      setProposedMonthly(Math.max(0, Math.round(raw)));
    }
  };

  const handleApply = () => {
    onApplySacrifice(activeIndex, proposedMonthly);
    setJustApplied(true);
    if (applyTimerRef.current) {
      clearTimeout(applyTimerRef.current);
    }
    applyTimerRef.current = setTimeout(() => {
      setJustApplied(false);
      applyTimerRef.current = null;
    }, 2000);
  };

  const sliderMax = Math.max(2500, sim.maxRecommendedMonthly + 500);
  const sgWidthPct =
    sim.concessionalCapAnnual > 0
      ? Math.min(100, Math.round((sim.employerSgAnnual / sim.concessionalCapAnnual) * 100))
      : 0;
  const sacWidthPct =
    sim.concessionalCapAnnual > 0
      ? Math.min(
          Math.max(0, 100 - sgWidthPct),
          Math.round((sim.proposedSacrificeAnnual / sim.concessionalCapAnnual) * 100)
        )
      : 0;

  const isSameAsApplied =
    Math.abs(proposedMonthly - sim.currentSacrificeMonthly) < 0.5 &&
    (activePartner.salarySacrificeFrequency || 'monthly') === 'monthly';

  const concessionalTaxPct = Math.round(ATO_TAX_CONFIG.superConcessionalTaxRate * 100);

  const takeHomeLabel =
    sim.monthlyTakeHomeCostVsZero > 0
      ? `-${formatMoney(Math.round(sim.monthlyTakeHomeCostVsZero))}/mo`
      : '$0/mo';

  return (
    <section
      className="super-optimizer-card"
      aria-label="Superannuation Salary Sacrifice Estimator"
    >
      <div className="super-optimizer-header">
        <div className="super-optimizer-title-group">
          <TrendingUp className="icon-md text-mint inline-icon" aria-hidden="true" />
          <div>
            <h3 className="super-optimizer-title">Super Salary Sacrifice Estimator</h3>
            <p className="super-optimizer-subtitle">
              Illustrate pre-tax contributions against the FY 2026–27{' '}
              {formatMoney(ATO_TAX_CONFIG.superConcessionalCapAnnual)}/yr concessional cap (
              {concessionalTaxPct}% fund tax).
            </p>
          </div>
        </div>

        <div className="super-partner-pills" role="group" aria-label="Partner to estimate">
          {safePartners.map((partner, idx) => {
            const isActive = idx === activeIndex;
            return (
              <button
                key={partner.id || idx}
                type="button"
                className={`super-partner-btn ${isActive ? 'active' : ''}`}
                aria-pressed={isActive}
                onClick={() => handleSelectPartner(idx)}
              >
                {partner.name || `Partner ${idx + 1}`}
              </button>
            );
          })}
        </div>
      </div>

      {/* Concessional Cap Meter */}
      <div className="super-cap-meter">
        <div className="super-cap-row">
          <span className="super-cap-label">
            Concessional Cap Usage ({formatMoney(Math.round(sim.totalConcessionalAnnual))} /{' '}
            {formatMoney(sim.concessionalCapAnnual)} yr)
          </span>
          <span className={`super-cap-badge ${sim.exceedsCap ? 'over' : ''}`}>
            {sim.exceedsCap ? 'Over Cap' : `${sim.capUsagePercent}% used`}
          </span>
        </div>

        <div className="super-cap-track" aria-hidden="true">
          <div className="super-cap-sg" style={{ width: `${sgWidthPct}%` }} />
          <div
            className={`super-cap-sac ${sim.exceedsCap ? 'super-cap-bar-over' : ''}`}
            style={{ width: `${sacWidthPct}%` }}
          />
        </div>

        <div className="super-cap-sub">
          <span>Employer SG: {formatMoney(Math.round(sim.employerSgAnnual))}/yr</span>
          <span>
            Remaining Headroom: {formatMoney(Math.round(sim.remainingCapAfterSacrificeAnnual))}/yr
          </span>
        </div>
      </div>

      {/* Presets & Slider Controls */}
      <div className="super-controls-block">
        <div className="super-preset-row" role="group" aria-label="Monthly sacrifice presets">
          {SUPER_SACRIFICE_PRESET_AMOUNTS.map((amt) => {
            const isSelected = proposedMonthly === amt;
            return (
              <button
                key={amt}
                type="button"
                className={`super-preset-chip ${isSelected ? 'active' : ''}`}
                aria-pressed={isSelected}
                onClick={() => {
                  clearAppliedFeedback();
                  setProposedMonthly(amt);
                }}
              >
                {formatMoney(amt)}/mo
              </button>
            );
          })}
          {sim.maxRecommendedMonthly > 0 && (
            <button
              type="button"
              className={`super-preset-chip ${proposedMonthly === sim.maxRecommendedMonthly ? 'active' : ''}`}
              aria-pressed={proposedMonthly === sim.maxRecommendedMonthly}
              onClick={() => {
                clearAppliedFeedback();
                setProposedMonthly(sim.maxRecommendedMonthly);
              }}
            >
              Cap Limit ({formatMoney(sim.maxRecommendedMonthly)})
            </button>
          )}
        </div>

        <div className="super-input-slider-row">
          <div className="input-prefix-wrapper super-number-wrap">
            <span className="input-prefix">$</span>
            <input
              type="number"
              min="0"
              max="100000"
              step="50"
              className="input-field"
              aria-label="Monthly salary sacrifice amount"
              value={proposedMonthly}
              onChange={handleNumberChange}
            />
            <span className="input-suffix">/mo</span>
          </div>

          <input
            type="range"
            min="0"
            max={sliderMax}
            step="50"
            className="super-range-slider"
            aria-label="Salary sacrifice monthly slider"
            value={Math.min(proposedMonthly, sliderMax)}
            onChange={handleSliderChange}
          />
        </div>
      </div>

      {/* 4-Box Live Impact Metrics */}
      <div className="super-metrics-grid">
        <div className="super-metric-box">
          <span className="super-metric-label">Take-Home Cost</span>
          <span className="super-metric-value">{takeHomeLabel}</span>
        </div>

        <div className="super-metric-box">
          <span className="super-metric-label">Net Super Added</span>
          <span className="super-metric-value text-mint">
            +{formatMoney(Math.round(sim.monthlyNetSuperBoostVsZero))}/mo
          </span>
        </div>

        <div className="super-metric-box">
          <span className="super-metric-label">Net Tax Saved</span>
          <span
            className={`super-metric-value ${sim.netAnnualTaxAdvantage >= 0 ? 'text-mint' : 'text-warning'}`}
          >
            {formatMoney(Math.round(sim.netAnnualTaxAdvantage), true)}/yr
          </span>
        </div>

        <div className="super-metric-box">
          <span className="super-metric-label">5-Yr Illustrative Super</span>
          <span className="super-metric-value text-mint">
            +{formatMoney(Math.round(sim.fiveYearExtraSuperWealth))}
          </span>
        </div>
      </div>

      {/* Contextual Cap / Marginal / HECS Banner */}
      {sim.exceedsCap ? (
        <div className="super-note-banner super-note-warning" role="status">
          <AlertTriangle className="icon-xs inline-icon" aria-hidden="true" />
          <span>
            Exceeds FY 2026–27 {formatMoney(sim.concessionalCapAnnual)} concessional cap by{' '}
            {formatMoney(Math.round(sim.capExcessAnnual))}/yr (Max {formatMoney(sim.maxRecommendedMonthly)}
            /mo without exceeding cap).
          </span>
        </div>
      ) : sim.proposedSacrificeMonthly > 0 && sim.netAnnualTaxAdvantage < 0 ? (
        <div className="super-note-banner super-note-warning" role="status">
          <AlertTriangle className="icon-xs inline-icon" aria-hidden="true" />
          <span>
            {concessionalTaxPct}% super fund tax exceeds your current marginal income tax rate,
            reducing net tax benefit.
          </span>
        </div>
      ) : activePartner.hasHecsHelpDebt && sim.hecsRepaymentAnnual > 0 ? (
        <div className="super-note-banner super-note-info" role="status">
          <Info className="icon-xs inline-icon" aria-hidden="true" />
          <span>
            HECS/HELP repayment stays unchanged at {formatMoney(Math.round(sim.hecsRepaymentAnnual / 12))}
            /mo (reportable super). {formatMoney(Math.round(sim.remainingCapAfterSacrificeAnnual))}/yr
            cap remaining.
          </span>
        </div>
      ) : (
        <div className="super-note-banner super-note-info" role="status">
          <Info className="icon-xs inline-icon" aria-hidden="true" />
          <span>
            {formatMoney(Math.round(sim.remainingCapAfterSacrificeAnnual))}/yr remaining under the{' '}
            {formatMoney(sim.concessionalCapAnnual)} concessional cap (
            {sim.effectiveTaxSavingPercent.toFixed(1)}% estimated tax difference).
          </span>
        </div>
      )}

      <button
        type="button"
        className="btn btn-primary super-apply-btn"
        disabled={isSameAsApplied && !justApplied}
        onClick={handleApply}
      >
        {justApplied
          ? 'Applied ✓'
          : `Apply ${formatMoney(Math.round(proposedMonthly))}/mo to ${sim.partnerName}`}
      </button>

      <p className="compliance-estimate-note" role="note">
        {GENERAL_INFO_DISCLAIMER}
      </p>
    </section>
  );
}
