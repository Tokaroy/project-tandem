import type {
  AustralianState,
  IndicativeLmiTier,
  StateStampDutyConfig
} from '../domain/types.ts';

/**
 * Australian State & Territory Transfer (Stamp) Duty, LMI & Serviceability Configuration (FY 2026–27)
 *
 * All statutory thresholds, rates, concession caps, LMI tiers, and APRA buffer parameters are
 * isolated here so domain math and UI layers remain strictly free of hardcoded statutory constants.
 *
 * Last Verified: 2026-12-07
 */

export const STAMP_DUTY_FY_LABEL = 'FY 2026–27';
export const STAMP_DUTY_LAST_VERIFIED = '2026-12-07';
export const APRA_SERVICEABILITY_BUFFER_PERCENT = 3.0;
export const DEFAULT_UPFRONT_PURCHASE_COSTS = 3500;
export const STANDARD_LVR_NO_LMI_PERCENT = 80;
export const FIRST_HOME_GUARANTEE_MAX_LVR_PERCENT = 95;

export const AUSTRALIAN_STATES: readonly AustralianState[] = [
  'NSW',
  'VIC',
  'QLD',
  'WA',
  'SA',
  'TAS',
  'ACT',
  'NT'
] as const;

/**
 * Indicative Lender's Mortgage Insurance (LMI) premium tiers as a percentage of the base loan
 * when Loan-to-Value Ratio (LVR) exceeds 80%.
 */
export const INDICATIVE_LMI_TIERS: readonly IndicativeLmiTier[] = [
  { maxLvrPercent: STANDARD_LVR_NO_LMI_PERCENT, ratePercentOfLoan: 0 },
  { maxLvrPercent: 85, ratePercentOfLoan: 1.1 },
  { maxLvrPercent: 90, ratePercentOfLoan: 2.15 },
  { maxLvrPercent: 95, ratePercentOfLoan: 3.65 },
  { maxLvrPercent: Infinity, ratePercentOfLoan: 4.5, exceedsMaxLvr: true }
] as const;

export const STATE_STAMP_DUTY_CONFIGS: Record<AustralianState, StateStampDutyConfig> = {
  NSW: {
    code: 'NSW',
    name: 'New South Wales',
    revenueOfficeName: 'Revenue NSW',
    sourceUrl: 'https://www.revenue.nsw.gov.au/taxes-duties-levies-royalties/transfer-duty',
    effectiveLabel: 'FY 2026–27 (CPI-indexed 1 Jul 2026)',
    roundingUnit: 100,
    minDuty: 20,
    generalBrackets: [
      { min: 0, max: 18000, baseDuty: 0, ratePer100: 1.25 },
      { min: 18000, max: 38000, baseDuty: 225, ratePer100: 1.5 },
      { min: 38000, max: 103000, baseDuty: 525, ratePer100: 1.75 },
      { min: 103000, max: 387000, baseDuty: 1662, ratePer100: 3.5 },
      { min: 387000, max: 1290000, baseDuty: 11602, ratePer100: 4.5 },
      { min: 1290000, max: 3870000, baseDuty: 52237, ratePer100: 5.5 },
      { min: 3870000, max: Infinity, baseDuty: 194137, ratePer100: 7.0 }
    ],
    fhbRules: {
      established: {
        mode: 'taper_duties_act',
        exemptionCap: 800000,
        concessionCap: 1000000,
        label: 'NSW First Home Buyers Assistance Scheme (FHBAS)'
      },
      new_home: {
        mode: 'taper_duties_act',
        exemptionCap: 800000,
        concessionCap: 1000000,
        label: 'NSW First Home Buyers Assistance Scheme (FHBAS)'
      },
      vacant_land: {
        mode: 'taper_duties_act',
        exemptionCap: 350000,
        concessionCap: 450000,
        label: 'NSW FHBAS Vacant Land Concession'
      }
    }
  },

  VIC: {
    code: 'VIC',
    name: 'Victoria',
    revenueOfficeName: 'State Revenue Office Victoria',
    sourceUrl: 'https://www.sro.vic.gov.au/land-transfer-duty',
    effectiveLabel: 'FY 2026–27',
    roundingUnit: 1,
    minDuty: 0,
    generalBrackets: [
      { min: 0, max: 25000, baseDuty: 0, ratePer100: 1.4 },
      { min: 25000, max: 130000, baseDuty: 350, ratePer100: 2.4 },
      { min: 130000, max: 960000, baseDuty: 2870, ratePer100: 6.0 },
      { min: 960000, max: 2000000, baseDuty: 0, ratePer100: 5.5, mode: 'total' },
      { min: 2000000, max: Infinity, baseDuty: 110000, ratePer100: 6.5 }
    ],
    ownerOccupierMaxValue: 550000,
    ownerOccupierLabel: 'VIC Principal Place of Residence (PPR) Concession',
    ownerOccupierAppliesToVacantLand: false,
    ownerOccupierBrackets: [
      { min: 0, max: 25000, baseDuty: 0, ratePer100: 1.4 },
      { min: 25000, max: 130000, baseDuty: 350, ratePer100: 2.4 },
      { min: 130000, max: 440000, baseDuty: 2870, ratePer100: 5.0 },
      { min: 440000, max: 550000, baseDuty: 18370, ratePer100: 6.0 }
    ],
    fhbRules: {
      established: {
        mode: 'taper_proportional',
        exemptionCap: 600000,
        concessionCap: 750000,
        label: 'VIC First Home Buyer Duty Exemption / Concession'
      },
      new_home: {
        mode: 'taper_proportional',
        exemptionCap: 600000,
        concessionCap: 750000,
        label: 'VIC First Home Buyer Duty Exemption / Concession'
      },
      vacant_land: {
        mode: 'taper_proportional',
        exemptionCap: 600000,
        concessionCap: 750000,
        label: 'VIC First Home Buyer Duty Exemption / Concession'
      }
    }
  },

  QLD: {
    code: 'QLD',
    name: 'Queensland',
    revenueOfficeName: 'Queensland Revenue Office',
    sourceUrl: 'https://qro.qld.gov.au/duties/transfer-duty/calculate/rates/',
    effectiveLabel: 'FY 2026–27 (incl. May 2025 New Home Exemption)',
    roundingUnit: 100,
    minDuty: 0,
    generalBrackets: [
      { min: 0, max: 5000, baseDuty: 0, ratePer100: 0 },
      { min: 5000, max: 75000, baseDuty: 0, ratePer100: 1.5 },
      { min: 75000, max: 540000, baseDuty: 1050, ratePer100: 3.5 },
      { min: 540000, max: 1000000, baseDuty: 17325, ratePer100: 4.5 },
      { min: 1000000, max: Infinity, baseDuty: 38025, ratePer100: 5.75 }
    ],
    ownerOccupierMaxValue: Infinity,
    ownerOccupierLabel: 'QLD Home Concession',
    ownerOccupierAppliesToVacantLand: false,
    ownerOccupierBrackets: [
      { min: 0, max: 350000, baseDuty: 0, ratePer100: 1.0 },
      { min: 350000, max: 540000, baseDuty: 3500, ratePer100: 3.5 },
      { min: 540000, max: 1000000, baseDuty: 10150, ratePer100: 4.5 },
      { min: 1000000, max: Infinity, baseDuty: 30850, ratePer100: 5.75 }
    ],
    fhbRules: {
      established: {
        mode: 'qld_rebate',
        exemptionCap: 700000,
        concessionCap: 800000,
        maxRebate: 17350,
        label: 'QLD First Home Concession (Established)'
      },
      new_home: {
        mode: 'full_exempt',
        label: 'QLD First Home (New Home) Exemption',
        note: 'Contracts from 1 May 2025 receive full $0 duty with no upper price cap on eligible new homes.'
      },
      vacant_land: {
        mode: 'full_exempt',
        label: 'QLD First Home Vacant Land Exemption',
        note: 'Contracts from 1 May 2025 receive full $0 duty with no upper price cap on vacant land for a first home build.'
      }
    }
  },

  WA: {
    code: 'WA',
    name: 'Western Australia',
    revenueOfficeName: 'RevenueWA',
    sourceUrl: 'https://www.wa.gov.au/organisation/department-of-finance/transfer-duty',
    effectiveLabel: 'FY 2026–27 (FHOR 7 May 2026+ thresholds)',
    roundingUnit: 100,
    minDuty: 0,
    generalBrackets: [
      { min: 0, max: 120000, baseDuty: 0, ratePer100: 1.9 },
      { min: 120000, max: 150000, baseDuty: 2280, ratePer100: 2.85 },
      { min: 150000, max: 360000, baseDuty: 3135, ratePer100: 3.8 },
      { min: 360000, max: 725000, baseDuty: 11115, ratePer100: 4.75 },
      { min: 725000, max: Infinity, baseDuty: 28453, ratePer100: 5.15 }
    ],
    fhbRules: {
      established: {
        mode: 'wa_concessional_rate',
        exemptionCap: 600000,
        concessionCap: 800000,
        concessionalRatePer100: 16.15,
        label: 'WA First Home Owner Rate (FHOR)'
      },
      new_home: {
        mode: 'wa_concessional_rate',
        exemptionCap: 600000,
        concessionCap: 800000,
        concessionalRatePer100: 16.15,
        label: 'WA First Home Owner Rate (FHOR)'
      },
      vacant_land: {
        mode: 'wa_concessional_rate',
        exemptionCap: 450000,
        concessionCap: 550000,
        concessionalRatePer100: 20.14,
        label: 'WA FHOR Vacant Land Concession'
      }
    }
  },

  SA: {
    code: 'SA',
    name: 'South Australia',
    revenueOfficeName: 'RevenueSA',
    sourceUrl: 'https://www.revenuesa.sa.gov.au/stampduty',
    effectiveLabel: 'FY 2026–27',
    roundingUnit: 100,
    minDuty: 0,
    generalBrackets: [
      { min: 0, max: 12000, baseDuty: 0, ratePer100: 1.0 },
      { min: 12000, max: 30000, baseDuty: 120, ratePer100: 2.0 },
      { min: 30000, max: 50000, baseDuty: 480, ratePer100: 3.0 },
      { min: 50000, max: 100000, baseDuty: 1080, ratePer100: 3.5 },
      { min: 100000, max: 200000, baseDuty: 2830, ratePer100: 4.0 },
      { min: 200000, max: 250000, baseDuty: 6830, ratePer100: 4.25 },
      { min: 250000, max: 300000, baseDuty: 8955, ratePer100: 4.75 },
      { min: 300000, max: 500000, baseDuty: 11330, ratePer100: 5.0 },
      { min: 500000, max: Infinity, baseDuty: 21330, ratePer100: 5.5 }
    ],
    fhbRules: {
      established: {
        mode: 'none',
        label: 'Standard Transfer Duty (SA Established Home)',
        note: 'SA First Home Buyer stamp duty relief applies only to brand-new homes, off-the-plan builds, and vacant land to build.'
      },
      new_home: {
        mode: 'full_exempt',
        label: 'SA First Home Buyer Relief (New Home — No Cap)'
      },
      vacant_land: {
        mode: 'full_exempt',
        label: 'SA First Home Buyer Relief (Vacant Land — No Cap)'
      }
    }
  },

  TAS: {
    code: 'TAS',
    name: 'Tasmania',
    revenueOfficeName: 'State Revenue Office Tasmania',
    sourceUrl: 'https://www.sro.tas.gov.au/property-transfer-duties',
    effectiveLabel: 'FY 2026–27',
    roundingUnit: 100,
    minDuty: 50,
    generalBrackets: [
      { min: 0, max: 3000, baseDuty: 50, ratePer100: 0 },
      { min: 3000, max: 25000, baseDuty: 50, ratePer100: 1.75 },
      { min: 25000, max: 75000, baseDuty: 435, ratePer100: 2.25 },
      { min: 75000, max: 200000, baseDuty: 1560, ratePer100: 3.5 },
      { min: 200000, max: 375000, baseDuty: 5935, ratePer100: 4.0 },
      { min: 375000, max: 725000, baseDuty: 12935, ratePer100: 4.25 },
      { min: 725000, max: Infinity, baseDuty: 27810, ratePer100: 4.5 }
    ],
    fhbRules: {
      established: {
        mode: 'none',
        label: 'Standard Transfer Duty (TAS)',
        note: 'TAS established-home FHB duty exemption ended 30 Jun 2026; eligible FY 2026–27 new builds may receive the $20,000 First Home Owner Grant.'
      },
      new_home: {
        mode: 'none',
        label: 'Standard Transfer Duty (TAS)',
        note: 'TAS established-home FHB duty exemption ended 30 Jun 2026; eligible FY 2026–27 new builds may receive the $20,000 First Home Owner Grant.'
      },
      vacant_land: {
        mode: 'none',
        label: 'Standard Transfer Duty (TAS)',
        note: 'TAS established-home FHB duty exemption ended 30 Jun 2026; eligible FY 2026–27 new builds may receive the $20,000 First Home Owner Grant.'
      }
    }
  },

  ACT: {
    code: 'ACT',
    name: 'Australian Capital Territory',
    revenueOfficeName: 'ACT Revenue Office',
    sourceUrl: 'https://www.revenue.act.gov.au/duties/conveyance-duty',
    effectiveLabel: 'FY 2026–27 (HBCS uncapped 1 Jul 2026+)',
    roundingUnit: 100,
    minDuty: 0,
    generalBrackets: [
      { min: 0, max: 200000, baseDuty: 0, ratePer100: 1.2 },
      { min: 200000, max: 300000, baseDuty: 2400, ratePer100: 2.2 },
      { min: 300000, max: 500000, baseDuty: 4600, ratePer100: 3.4 },
      { min: 500000, max: 750000, baseDuty: 11400, ratePer100: 4.32 },
      { min: 750000, max: 1000000, baseDuty: 22200, ratePer100: 5.9 },
      { min: 1000000, max: 1455000, baseDuty: 36950, ratePer100: 6.4 },
      { min: 1455000, max: Infinity, baseDuty: 0, ratePer100: 4.54, mode: 'total' }
    ],
    ownerOccupierMaxValue: Infinity,
    ownerOccupierLabel: 'ACT Owner-Occupier Conveyance Duty',
    ownerOccupierAppliesToVacantLand: true,
    ownerOccupierBrackets: [
      { min: 0, max: 260000, baseDuty: 0, ratePer100: 0.28 },
      { min: 260000, max: 300000, baseDuty: 728, ratePer100: 2.2 },
      { min: 300000, max: 500000, baseDuty: 1608, ratePer100: 3.4 },
      { min: 500000, max: 750000, baseDuty: 8408, ratePer100: 4.32 },
      { min: 750000, max: 1000000, baseDuty: 19208, ratePer100: 5.9 },
      { min: 1000000, max: 1455000, baseDuty: 33958, ratePer100: 6.4 },
      { min: 1455000, max: Infinity, baseDuty: 0, ratePer100: 4.54, mode: 'total' }
    ],
    fhbRules: {
      established: {
        mode: 'full_exempt',
        label: 'ACT Home Buyer Concession Scheme (HBCS — No Cap)'
      },
      new_home: {
        mode: 'full_exempt',
        label: 'ACT Home Buyer Concession Scheme (HBCS — No Cap)'
      },
      vacant_land: {
        mode: 'full_exempt',
        label: 'ACT Home Buyer Concession Scheme (HBCS — No Cap)'
      }
    }
  },

  NT: {
    code: 'NT',
    name: 'Northern Territory',
    revenueOfficeName: 'Territory Revenue Office (NT)',
    sourceUrl: 'https://treasury.nt.gov.au/dtf/territory-revenue-office/stamp-duty',
    effectiveLabel: 'FY 2026–27',
    roundingUnit: 1,
    minDuty: 0,
    generalBrackets: [],
    ntFormula: {
      maxValue: 525000,
      quadCoeff: 0.06571441,
      linearCoeff: 15,
      flatTiers: [
        { min: 525000, max: 3000000, ratePercent: 4.95 },
        { min: 3000000, max: 5000000, ratePercent: 5.75 },
        { min: 5000000, max: Infinity, ratePercent: 5.95 }
      ]
    },
    fhbRules: {
      established: {
        mode: 'none',
        label: 'Standard Stamp Duty (NT)',
        note: 'NT has no established-home FHB stamp duty discount; eligible new builds may access the $50,000 HomeGrown Territory Grant or House-and-Land Package Exemption.'
      },
      new_home: {
        mode: 'none',
        label: 'Standard Stamp Duty (NT)',
        note: 'Eligible new house-and-land packages may qualify for the NT House-and-Land Package Exemption and $50,000 HomeGrown Territory Grant.'
      },
      vacant_land: {
        mode: 'none',
        label: 'Standard Stamp Duty (NT)',
        note: 'Eligible vacant land purchased with a single build contract may qualify for the NT House-and-Land Package Exemption and $50,000 HomeGrown Territory Grant.'
      }
    }
  }
};
