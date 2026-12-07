import { ATO_TAX_CONFIG } from '../config/atoTaxConfig.ts';
import { calculatePartnerPosition } from './calculator.ts';
import type {
  SuperSacrificeSimulationInput,
  SuperSacrificeSimulationResult
} from './types.ts';

export const SUPER_SACRIFICE_PRESET_AMOUNTS = [0, 250, 500, 1000, 1500] as const;

/**
 * Simulates pre-tax superannuation salary sacrifice for a single partner against
 * the ATO FY 2026-27 concessional cap, income tax + Medicare savings, 15% super fund tax,
 * reportable HELP interaction, and 5-year compounded retirement boost.
 */
export function calculateSuperSacrificeOptimization(
  input: SuperSacrificeSimulationInput
): SuperSacrificeSimulationResult {
  const safeInput =
    input && typeof input === 'object'
      ? input
      : ({} as Partial<SuperSacrificeSimulationInput>);
  const {
    partner,
    proposedSacrificeMonthly,
    annualReturnRate = 0.06,
    years = 5
  } = safeInput;

  const rawProposed = Number(proposedSacrificeMonthly);
  const safeProposedMonthly = Number.isFinite(rawProposed) ? Math.max(0, rawProposed) : 0;

  const rawRate = Number(annualReturnRate);
  const safeRate = Number.isFinite(rawRate) && rawRate >= 0 ? rawRate : 0.06;

  const rawYears = Number(years);
  const safeYears = Number.isFinite(rawYears) && rawYears >= 0 ? rawYears : 5;

  const safePartner = partner && typeof partner === 'object' ? partner : null;
  const zeroPos = calculatePartnerPosition(
    safePartner
      ? {
          ...safePartner,
          salarySacrificeAmount: 0,
          salarySacrificeFrequency: 'monthly'
        }
      : null
  );
  const currentPos = calculatePartnerPosition(safePartner);
  const proposedPos = calculatePartnerPosition(
    safePartner
      ? {
          ...safePartner,
          salarySacrificeAmount: safeProposedMonthly,
          salarySacrificeFrequency: 'monthly'
        }
      : null
  );

  const employerSgAnnual = zeroPos?.superGuaranteeAnnual ?? 0;
  const concessionalCapAnnual = ATO_TAX_CONFIG.superConcessionalCapAnnual;
  const proposedSacrificeAnnual = safeProposedMonthly * 12;
  const totalConcessionalAnnual = employerSgAnnual + proposedSacrificeAnnual;

  const remainingCapBeforeSacrificeAnnual = Math.max(0, concessionalCapAnnual - employerSgAnnual);
  const remainingCapAfterSacrificeAnnual = Math.max(
    0,
    concessionalCapAnnual - totalConcessionalAnnual
  );
  const capExcessAnnual = Math.max(0, totalConcessionalAnnual - concessionalCapAnnual);
  const exceedsCap = capExcessAnnual > 0;
  const capUsagePercent =
    concessionalCapAnnual > 0
      ? Math.min(100, Math.round((totalConcessionalAnnual / concessionalCapAnnual) * 100))
      : 0;

  const grossCashAnnual =
    (zeroPos?.primarySalaryAnnual ?? 0) + (zeroPos?.extraIncomesAnnual ?? 0);
  const maxRecommendedMonthly = Math.floor(
    Math.min(remainingCapBeforeSacrificeAnnual, grossCashAnnual) / 12
  );

  const annualIncomeTaxSaved = Math.max(
    0,
    (zeroPos?.totalTaxAnnual ?? 0) - (proposedPos?.totalTaxAnnual ?? 0)
  );
  const annualSuperFundTax = proposedSacrificeAnnual * ATO_TAX_CONFIG.superConcessionalTaxRate;
  const netAnnualTaxAdvantage = annualIncomeTaxSaved - annualSuperFundTax;

  const monthlyTakeHomeCostVsZero = Math.max(
    0,
    (zeroPos?.spendableIncomeMonthly ?? 0) - (proposedPos?.spendableIncomeMonthly ?? 0)
  );
  const monthlyNetSuperBoostVsZero = Math.max(
    0,
    (proposedPos?.superMonthly ?? 0) - (zeroPos?.superMonthly ?? 0)
  );

  const monthlyTakeHomeDeltaVsCurrent =
    (proposedPos?.spendableIncomeMonthly ?? 0) - (currentPos?.spendableIncomeMonthly ?? 0);
  const monthlyNetSuperDeltaVsCurrent =
    (proposedPos?.superMonthly ?? 0) - (currentPos?.superMonthly ?? 0);

  const hecsRepaymentAnnual = proposedPos?.hecsRepaymentAnnual ?? 0;
  const hecsUnchanged =
    Boolean(safePartner?.hasHecsHelpDebt) &&
    Math.abs(hecsRepaymentAnnual - (zeroPos?.hecsRepaymentAnnual ?? 0)) < 1e-6;

  const rawCompoundFactor =
    safeRate > 1e-9 ? (Math.pow(1 + safeRate, safeYears) - 1) / safeRate : safeYears;
  const compoundFactor = Number.isFinite(rawCompoundFactor) ? rawCompoundFactor : safeYears;
  const rawFiveYearWealth = monthlyNetSuperBoostVsZero * 12 * compoundFactor;
  const fiveYearExtraSuperWealth = Number.isFinite(rawFiveYearWealth) ? rawFiveYearWealth : 0;
  const effectiveTaxSavingPercent =
    proposedSacrificeAnnual > 0 ? (netAnnualTaxAdvantage / proposedSacrificeAnnual) * 100 : 0;

  return {
    partnerName: safePartner?.name || 'Partner',
    currentSacrificeMonthly: currentPos?.salarySacrificeMonthly ?? 0,
    proposedSacrificeMonthly: safeProposedMonthly,
    proposedSacrificeAnnual,
    employerSgAnnual,
    concessionalCapAnnual,
    totalConcessionalAnnual,
    remainingCapBeforeSacrificeAnnual,
    remainingCapAfterSacrificeAnnual,
    capExcessAnnual,
    exceedsCap,
    capUsagePercent,
    maxRecommendedMonthly,
    annualIncomeTaxSaved,
    annualSuperFundTax,
    netAnnualTaxAdvantage,
    monthlyTakeHomeCostVsZero,
    monthlyNetSuperBoostVsZero,
    monthlyTakeHomeDeltaVsCurrent,
    monthlyNetSuperDeltaVsCurrent,
    hecsUnchanged,
    hecsRepaymentAnnual,
    fiveYearExtraSuperWealth,
    effectiveTaxSavingPercent
  };
}
