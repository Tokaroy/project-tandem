import { useState, useMemo, type ChangeEvent } from 'react';
import { Home } from 'lucide-react';
import {
  MORTGAGE_HIKE_STEPS,
  calculateMortgageRateStress
} from '../../domain/mortgage.ts';
import { formatMoney } from '../../utils/formatters.ts';

export interface ApplyMortgageStressPayload {
  name: string;
  rateHikePercent: number;
  stressedRatePercent: number;
  monthlyIncrease: number;
}

export interface MortgageStressTesterProps {
  baselineNetCashflowMonthly: number;
  savingsTargetMonthly: number;
  onApplyScenario: (payload: ApplyMortgageStressPayload) => void;
}

function parseFiniteNonNegative(rawValue: string, fallback: number, max: number): number {
  const num = Number(rawValue);
  if (!Number.isFinite(num)) return fallback;
  return Math.min(max, Math.max(0, num));
}

/**
 * Interactive P&I Mortgage Rate Hike Stress-Tester (+0.25% to +3.00%) inside What-If Scenarios.
 */
export function MortgageStressTester({
  baselineNetCashflowMonthly,
  savingsTargetMonthly,
  onApplyScenario
}: MortgageStressTesterProps) {
  const [loanBalance, setLoanBalance] = useState(650000);
  const [currentRatePercent, setCurrentRatePercent] = useState(6.25);
  const [remainingYears, setRemainingYears] = useState(25);
  const [rateHikePercent, setRateHikePercent] = useState(1.0);

  const result = useMemo(
    () =>
      calculateMortgageRateStress({
        loanBalance,
        currentRatePercent,
        rateHikePercent,
        remainingYears,
        baselineNetCashflowMonthly,
        savingsTargetMonthly
      }),
    [
      loanBalance,
      currentRatePercent,
      rateHikePercent,
      remainingYears,
      baselineNetCashflowMonthly,
      savingsTargetMonthly
    ]
  );

  const handleSliderChange = (e: ChangeEvent<HTMLInputElement>) => {
    const raw = Number(e.target.value);
    if (Number.isFinite(raw)) {
      setRateHikePercent(Math.min(3, Math.max(0.25, raw)));
    }
  };

  const roundedMonthlyIncrease = Math.round(result.monthlyIncrease);
  const roundedAnnualIncrease = Math.round(result.annualIncrease);
  const netBufferMargin = Math.max(
    0,
    Math.round(result.stressedNetCashflowMonthly - savingsTargetMonthly)
  );

  return (
    <section
      className="mortgage-stress-card"
      aria-label="Mortgage Rate Hike Stress-Tester"
    >
      <div className="mortgage-stress-header">
        <div className="mortgage-title-group">
          <Home size={16} className="text-primary inline-icon" aria-hidden="true" />
          <div>
            <h3 className="mortgage-stress-title">Mortgage Rate Hike Stress-Tester</h3>
            <p className="mortgage-stress-subtitle">
              Model RBA / lender rate rises (+0.25% to +3.00%) against your household buffer.
            </p>
          </div>
        </div>
        <span className="mortgage-rate-pill">+{result.rateHikePercent.toFixed(2)}% shock</span>
      </div>

      {/* Mortgage Loan Parameters */}
      <div className="mortgage-inputs-grid">
        <label className="mortgage-field">
          <span className="mortgage-field-label">Loan Balance</span>
          <div className="mortgage-input-wrap">
            <span className="mortgage-input-prefix" aria-hidden="true">
              $
            </span>
            <input
              type="number"
              min="0"
              max="100000000"
              step="10000"
              aria-label="Mortgage loan balance"
              className="mortgage-number-input has-prefix"
              value={loanBalance}
              onChange={(e) =>
                setLoanBalance(parseFiniteNonNegative(e.target.value, 0, 100_000_000))
              }
            />
          </div>
        </label>

        <label className="mortgage-field">
          <span className="mortgage-field-label">Current Rate</span>
          <div className="mortgage-input-wrap">
            <input
              type="number"
              min="0"
              max="30"
              step="0.05"
              aria-label="Current interest rate percent"
              className="mortgage-number-input has-suffix"
              value={currentRatePercent}
              onChange={(e) =>
                setCurrentRatePercent(parseFiniteNonNegative(e.target.value, 0, 30))
              }
            />
            <span className="mortgage-input-suffix" aria-hidden="true">
              % p.a.
            </span>
          </div>
        </label>

        <label className="mortgage-field">
          <span className="mortgage-field-label">Remaining Term</span>
          <div className="mortgage-input-wrap">
            <input
              type="number"
              min="1"
              max="50"
              step="1"
              aria-label="Remaining loan term years"
              className="mortgage-number-input has-suffix"
              value={remainingYears}
              onChange={(e) => setRemainingYears(parseFiniteNonNegative(e.target.value, 0, 50))}
            />
            <span className="mortgage-input-suffix" aria-hidden="true">
              yrs
            </span>
          </div>
        </label>
      </div>

      {/* Rate Hike Increment Selector */}
      <div className="mortgage-hike-controls">
        <div className="mortgage-hike-chips" role="group" aria-label="Rate hike presets">
          {MORTGAGE_HIKE_STEPS.map((step) => {
            const isSelected = Math.abs(rateHikePercent - step) < 0.001;
            return (
              <button
                key={step}
                type="button"
                className={`mortgage-hike-chip ${isSelected ? 'active' : ''}`}
                aria-pressed={isSelected}
                onClick={() => setRateHikePercent(step)}
              >
                +{step.toFixed(2)}%
              </button>
            );
          })}
        </div>

        <input
          type="range"
          min="0.25"
          max="3"
          step="0.25"
          value={rateHikePercent}
          onChange={handleSliderChange}
          aria-label="Mortgage interest rate hike percentage"
          className="mortgage-hike-slider"
        />
      </div>

      {/* Live Repayment & Buffer Impact */}
      <div className="mortgage-metrics-grid">
        <div className="mortgage-metric-box">
          <span className="mortgage-metric-label">
            Current ({result.currentRatePercent.toFixed(2)}%)
          </span>
          <span className="mortgage-metric-value">
            {formatMoney(Math.round(result.baseMonthlyRepayment))}/mo
          </span>
        </div>

        <div className="mortgage-metric-box">
          <span className="mortgage-metric-label">
            Stressed ({result.stressedRatePercent.toFixed(2)}%)
          </span>
          <span className="mortgage-metric-value">
            {formatMoney(Math.round(result.stressedMonthlyRepayment))}/mo
          </span>
        </div>

        <div className="mortgage-metric-box">
          <span className="mortgage-metric-label">Monthly Shock</span>
          <span className="mortgage-metric-value mortgage-metric-shock">
            +{formatMoney(roundedMonthlyIncrease)}/mo
          </span>
        </div>

        <div className="mortgage-metric-box">
          <span className="mortgage-metric-label">Annual Impact</span>
          <span className="mortgage-metric-value">+{formatMoney(roundedAnnualIncrease)}/yr</span>
        </div>
      </div>

      <div
        className={`mortgage-buffer-banner ${
          result.clearsSavingsTarget ? 'mortgage-buffer-ok' : 'mortgage-buffer-shortfall'
        }`}
      >
        {result.clearsSavingsTarget ? (
          <span>
            Clears {formatMoney(savingsTargetMonthly)}/mo savings target (+
            {formatMoney(netBufferMargin)}/mo ahead)
          </span>
        ) : (
          <span>
            Shortfall of {formatMoney(Math.round(result.shortfallMonthly))}/mo vs{' '}
            {formatMoney(savingsTargetMonthly)}/mo savings target
          </span>
        )}
      </div>

      <button
        type="button"
        className="btn btn-primary mortgage-apply-btn"
        disabled={roundedMonthlyIncrease <= 0}
        onClick={() =>
          onApplyScenario({
            name: `Mortgage +${result.rateHikePercent.toFixed(2)}%`,
            rateHikePercent: result.rateHikePercent,
            stressedRatePercent: result.stressedRatePercent,
            monthlyIncrease: roundedMonthlyIncrease
          })
        }
      >
        Apply +{result.rateHikePercent.toFixed(2)}% Hike as Scenario
      </button>
    </section>
  );
}
