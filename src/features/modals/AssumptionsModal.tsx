import { useEffect } from 'react';
import { X, ExternalLink, ShieldCheck, Info } from 'lucide-react';
import { ATO_TAX_CONFIG } from '../../config/atoTaxConfig.ts';
import {
  APRA_SERVICEABILITY_BUFFER_PERCENT,
  AUSTRALIAN_STATES,
  FIRST_HOME_GUARANTEE_MAX_LVR_PERCENT,
  INDICATIVE_LMI_TIERS,
  STAMP_DUTY_FY_LABEL,
  STAMP_DUTY_LAST_VERIFIED,
  STANDARD_LVR_NO_LMI_PERCENT,
  STATE_STAMP_DUTY_CONFIGS
} from '../../config/stampDutyConfig.ts';
import type { HecsBracket, TaxBracket } from '../../domain/types.ts';

export interface AssumptionsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function formatThresholdRange(min: number, max: number): string {
  if (min === 0) {
    return `$0 – $${max.toLocaleString()}`;
  }
  if (!Number.isFinite(max)) {
    return `$${(min + 1).toLocaleString()} and above`;
  }
  return `$${(min + 1).toLocaleString()} – $${max.toLocaleString()}`;
}

function formatTaxRule(bracket: TaxBracket): string {
  if (bracket.rate === 0) {
    return 'Nil';
  }
  const cents = Math.round(bracket.rate * 100);
  if (bracket.baseTax <= 0) {
    return `${cents}c for each $1 over $${bracket.min.toLocaleString()}`;
  }
  return `$${bracket.baseTax.toLocaleString()} + ${cents}c for each $1 over $${bracket.min.toLocaleString()}`;
}

function formatHecsRule(bracket: HecsBracket): string {
  if (bracket.rate === 0) {
    return 'Nil';
  }
  const pct = Math.round(bracket.rate * 100);
  if (bracket.mode === 'total') {
    return `${pct}% of total repayment income`;
  }
  if (bracket.baseRepayment <= 0) {
    return `${pct}c for each $1 over $${bracket.min.toLocaleString()}`;
  }
  return `$${bracket.baseRepayment.toLocaleString()} + ${pct}c for each $1 over $${bracket.min.toLocaleString()}`;
}

export function AssumptionsModal({ isOpen, onClose }: AssumptionsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hecsNilThreshold = ATO_TAX_CONFIG.hecsHelpBrackets[0]?.max ?? 0;

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        role="dialog"
        aria-modal="true"
        aria-labelledby="assumptions-modal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-title-group">
            <ShieldCheck className="icon-md text-success inline-icon" aria-hidden="true" />
            <h2 id="assumptions-modal-title" className="modal-title">
              ATO Tax Rates &amp; Financial Assumptions
            </h2>
          </div>
          <button
            type="button"
            className="btn-icon-close"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X className="icon-sm" aria-hidden="true" />
          </button>
        </div>

        <div className="modal-body">
          <div className="modal-alert modal-alert-info">
            <Info className="icon-sm inline-icon text-info" aria-hidden="true" />
            <div>
              <strong>Source Citation &amp; Effective Date:</strong>
              <p>
                Calculations use official Australian Taxation Office (ATO) individual resident income
                tax brackets and marginal HELP thresholds for {ATO_TAX_CONFIG.financialYearLabel}.
                Last verified: <strong>{ATO_TAX_CONFIG.lastVerifiedDate}</strong>.
              </p>
            </div>
          </div>

          <h3 className="modal-section-title">
            1. ATO Resident Tax Brackets ({ATO_TAX_CONFIG.financialYearLabel})
          </h3>
          <div className="table-responsive">
            <table className="modal-table">
              <thead>
                <tr>
                  <th>Taxable Income Threshold</th>
                  <th>Tax Rate</th>
                  <th>Base Tax Calculation</th>
                </tr>
              </thead>
              <tbody>
                {ATO_TAX_CONFIG.taxBrackets.map((bracket) => (
                  <tr key={bracket.min}>
                    <td>{formatThresholdRange(bracket.min, bracket.max)}</td>
                    <td>{Math.round(bracket.rate * 100)}%</td>
                    <td>{formatTaxRule(bracket)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="modal-section-title">
            2. ATO HECS / HELP Student Loan Compulsory Repayments
          </h3>
          <p className="text-xs text-muted" style={{ marginBottom: '0.5rem' }}>
            Compulsory repayments apply under the marginal HELP system once repayment income exceeds
            the ${hecsNilThreshold.toLocaleString()} threshold:
          </p>
          <div className="table-responsive">
            <table className="modal-table">
              <thead>
                <tr>
                  <th>Repayment Income Threshold</th>
                  <th>Marginal / Effective Rule</th>
                </tr>
              </thead>
              <tbody>
                {ATO_TAX_CONFIG.hecsHelpBrackets.map((bracket) => (
                  <tr key={bracket.min}>
                    <td>{formatThresholdRange(bracket.min, bracket.max)}</td>
                    <td>{formatHecsRule(bracket)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h3 className="modal-section-title">
            3. Medicare Levy, Salary Sacrifice &amp; Super Guarantee
          </h3>
          <ul className="modal-list">
            <li>
              <strong>Medicare Levy:</strong> Standard rate of{' '}
              <code>{(ATO_TAX_CONFIG.medicareLevyRate * 100).toFixed(1)}%</code> applied to taxable
              income.
            </li>
            <li>
              <strong>Superannuation Guarantee (SG):</strong> Standard employer rate of{' '}
              <code>{ATO_TAX_CONFIG.defaultSuperGuaranteeRate.toFixed(1)}%</code>. Tracked as
              locked retirement wealth and excluded from cashflow.
            </li>
            <li>
              <strong>Salary Sacrifice to Super:</strong> Pre-tax contributions reduce gross taxable
              income while entering your super fund net of{' '}
              {Math.round(ATO_TAX_CONFIG.superConcessionalTaxRate * 100)}% fund concessional tax,
              subject to the{' '}
              <code>${ATO_TAX_CONFIG.superConcessionalCapAnnual.toLocaleString()}/yr</code>{' '}
              concessional contributions cap (including employer SG).
            </li>
          </ul>

          <h3 className="modal-section-title">4. Frequency Normalisation Formulae</h3>
          <ul className="modal-list">
            <li>
              <strong>Weekly:</strong> Amount × 52 weeks / 12 months
            </li>
            <li>
              <strong>Fortnightly:</strong> Amount × 26 fortnights / 12 months
            </li>
            <li>
              <strong>Monthly:</strong> Direct monthly amount
            </li>
            <li>
              <strong>Annual:</strong> Amount / 12 months
            </li>
          </ul>

          <h3 className="modal-section-title">
            5. Australian Property Stamp Duty &amp; LVR Assumptions ({STAMP_DUTY_FY_LABEL})
          </h3>
          <p className="text-xs text-muted" style={{ marginBottom: '0.5rem' }}>
            Transfer duty schedules across all 8 Australian states &amp; territories (verified{' '}
            {STAMP_DUTY_LAST_VERIFIED}), indicative LMI above {STANDARD_LVR_NO_LMI_PERCENT}% LVR (up
            to{' '}
            <code>
              {(
                INDICATIVE_LMI_TIERS.find(
                  (t) =>
                    Number.isFinite(t.maxLvrPercent) &&
                    t.maxLvrPercent === FIRST_HOME_GUARANTEE_MAX_LVR_PERCENT
                )?.ratePercentOfLoan ?? 0
              ).toFixed(2)}
              %
            </code>{' '}
            at {FIRST_HOME_GUARANTEE_MAX_LVR_PERCENT}% LVR unless waived under the First Home
            Guarantee), and APRA{' '}
            <code>+{APRA_SERVICEABILITY_BUFFER_PERCENT.toFixed(1)}%</code> serviceability buffer:
          </p>
          <ul className="modal-list">
            {AUSTRALIAN_STATES.map((code) => {
              const cfg = STATE_STAMP_DUTY_CONFIGS[code];
              return (
                <li key={code}>
                  <strong>{cfg.code}</strong> ({cfg.effectiveLabel}):{' '}
                  <a
                    href={cfg.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="link-external"
                  >
                    {cfg.revenueOfficeName}{' '}
                    <ExternalLink className="icon-xs inline-icon" aria-hidden="true" />
                  </a>
                </li>
              );
            })}
          </ul>

          <div className="modal-alert modal-alert-warning">
            <strong>Important Disclaimer:</strong>
            <p>{ATO_TAX_CONFIG.disclaimer}</p>
          </div>

          <div className="modal-links">
            <a
              href={ATO_TAX_CONFIG.sourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="link-external"
            >
              Verify tax rates on official ATO website{' '}
              <ExternalLink className="icon-xs inline-icon" aria-hidden="true" />
            </a>
            <a
              href={ATO_TAX_CONFIG.hecsSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="link-external"
            >
              Verify HELP repayment thresholds on ATO website{' '}
              <ExternalLink className="icon-xs inline-icon" aria-hidden="true" />
            </a>
            <a
              href={ATO_TAX_CONFIG.superCapSourceUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="link-external"
            >
              Verify super concessional cap on ATO website{' '}
              <ExternalLink className="icon-xs inline-icon" aria-hidden="true" />
            </a>
          </div>
        </div>

        <div className="modal-footer">
          <button type="button" className="btn btn-primary" onClick={onClose}>
            Got it, Back to App
          </button>
        </div>
      </div>
    </div>
  );
}
