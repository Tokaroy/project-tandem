import type { AtoTaxConfig } from '../domain/types.ts';

/**
 * ATO (Australian Taxation Office) Tax Brackets & Super Guarantee Configuration
 *
 * Sources:
 * - ATO Individual Income Tax Rates (FY 2026-27 resident rates effective 1 July 2026):
 *   https://www.ato.gov.au/tax-rates-and-codes/tax-rates-australian-residents
 * - ATO Study and Training Support Loans (FY 2026-27 marginal HELP repayment thresholds):
 *   https://www.ato.gov.au/tax-rates-and-codes/study-and-training-support-loans-rates-and-repayment-thresholds
 * - ATO Medicare Levy (2.0% standard rate):
 *   https://www.ato.gov.au/individuals-and-families/medicare-and-private-health-insurance/medicare-levy
 * - Superannuation Guarantee (SG) rate (12.0% from 1 July 2025 onwards):
 *   https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds/super-guarantee-percentage
 * - ATO Concessional Contributions Cap ($32,500 p.a. for FY 2026-27):
 *   https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds/contributions-caps
 *
 * Last Verified: 2026-12-07
 */

export const ATO_TAX_CONFIG: AtoTaxConfig = {
  financialYearLabel: 'FY 2026–27 (15% Bracket & Marginal HELP Rates)',
  sourceName: 'Australian Taxation Office (ATO)',
  sourceUrl: 'https://www.ato.gov.au/tax-rates-and-codes/tax-rates-australian-residents',
  hecsSourceUrl:
    'https://www.ato.gov.au/tax-rates-and-codes/study-and-training-support-loans-rates-and-repayment-thresholds',
  superCapSourceUrl:
    'https://www.ato.gov.au/tax-rates-and-codes/key-superannuation-rates-and-thresholds/contributions-caps',
  lastVerifiedDate: '2026-12-07',

  // Default Super Guarantee Rate (12%)
  defaultSuperGuaranteeRate: 12.0,

  // Standard Medicare Levy Rate (2%)
  medicareLevyRate: 0.02,

  // Resident Tax Brackets (FY 2026-27)
  taxBrackets: [
    { min: 0, max: 18200, rate: 0.00, baseTax: 0 },
    { min: 18200, max: 45000, rate: 0.15, baseTax: 0 },
    { min: 45000, max: 135000, rate: 0.30, baseTax: 4020 },
    { min: 135000, max: 190000, rate: 0.37, baseTax: 31020 },
    { min: 190000, max: Infinity, rate: 0.45, baseTax: 51370 }
  ],

  // Superannuation Concessional Tax Rate (15% fund tax on salary sacrifice) & FY 2026-27 Cap ($32,500)
  superConcessionalTaxRate: 0.15,
  superConcessionalCapAnnual: 32500,

  // ATO HECS/HELP Marginal Compulsory Repayment Thresholds & Rates (FY 2026-27)
  hecsHelpBrackets: [
    { min: 0, max: 69528, rate: 0.00, baseRepayment: 0, mode: 'marginal' },
    { min: 69528, max: 129717, rate: 0.15, baseRepayment: 0, mode: 'marginal' },
    { min: 129717, max: 186050, rate: 0.17, baseRepayment: 9028, mode: 'marginal' },
    { min: 186050, max: Infinity, rate: 0.10, baseRepayment: 0, mode: 'total' }
  ],

  disclaimer:
    'All tax, superannuation, and cashflow figures are illustrative mathematical estimates based on FY 2026–27 ATO individual resident tax rates, 2% Medicare levy, marginal HECS/HELP repayment thresholds, and concessional super caps. Does not account for tax offsets (e.g. LITO), Division 293, or private health insurance rebate. General information only — this tool does NOT constitute personal financial, superannuation, credit, or tax advice. Consider consulting a licensed financial adviser or registered tax agent.'
};

export const GENERAL_INFO_DISCLAIMER =
  'Illustrative estimate only — general information, not personal financial, superannuation, credit, or tax advice. Consider consulting a licensed financial adviser or registered tax agent.';
