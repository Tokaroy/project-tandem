import { describe, it, expect } from 'vitest';
import {
  APRA_SERVICEABILITY_BUFFER_PERCENT,
  AUSTRALIAN_STATES,
  DEFAULT_UPFRONT_PURCHASE_COSTS,
  STATE_STAMP_DUTY_CONFIGS
} from '../config/stampDutyConfig.ts';
import { calculateMonthlyMortgageRepayment } from './mortgage.ts';
import {
  buildPropertyScenarioExpenses,
  calculatePropertyPurchasePlan,
  calculateReplacedHousingMonthly,
  estimateIndicativeLmi
} from './propertyPlanner.ts';
import type { AustralianState, Expense } from './types.ts';

describe('domain/propertyPlanner — 8-State FY 2026–27 Stamp Duty, LMI, APRA & Cashflow', () => {
  describe('STATE_STAMP_DUTY_CONFIGS coverage', () => {
    it('defines complete FY 2026–27 metadata and revenue office URLs for all 8 states & territories', () => {
      expect(AUSTRALIAN_STATES).toEqual(['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT']);
      for (const state of AUSTRALIAN_STATES) {
        const cfg = STATE_STAMP_DUTY_CONFIGS[state];
        expect(cfg.code).toBe(state);
        expect(cfg.sourceUrl).toMatch(/^https:\/\//);
        expect(cfg.revenueOfficeName.trim().length).toBeGreaterThan(0);
      }
    });
  });

  describe('NSW Stamp Duty & FHBAS (FY 2026–27)', () => {
    it('applies full exemption at $800k, exact Duties Act taper at $900k ($19,594), and full duty at $1M ($39,187)', () => {
      const at800k = calculateStampDutyResult('NSW', 800_000, 'first_home', 'established');
      expect(at800k.generalDuty).toBe(30_187);
      expect(at800k.dutyPayable).toBe(0);
      expect(at800k.concessionSavings).toBe(30_187);
      expect(at800k.isFullExemption).toBe(true);

      const newHome800k = calculateStampDutyResult('NSW', 800_000, 'first_home', 'new_home');
      expect(newHome800k.dutyPayable).toBe(0);
      expect(newHome800k.isFullExemption).toBe(true);

      const at900k = calculateStampDutyResult('NSW', 900_000, 'first_home', 'established');
      expect(at900k.generalDuty).toBe(34_687);
      expect(at900k.dutyPayable).toBe(19_594);
      expect(at900k.concessionSavings).toBe(15_093);
      expect(at900k.isFullExemption).toBe(false);

      const at1M = calculateStampDutyResult('NSW', 1_000_000, 'first_home', 'established');
      expect(at1M.generalDuty).toBe(39_187);
      expect(at1M.dutyPayable).toBe(39_187);
      expect(at1M.concessionSavings).toBe(0);
      expect(at1M.isFullExemption).toBe(false);
    });

    it('applies vacant land FHBAS caps ($350k exempt, $400k tapered, $450k full)', () => {
      const land350k = calculateStampDutyResult('NSW', 350_000, 'first_home', 'vacant_land');
      expect(land350k.generalDuty).toBe(10_307);
      expect(land350k.dutyPayable).toBe(0);
      expect(land350k.isFullExemption).toBe(true);

      const land400k = calculateStampDutyResult('NSW', 400_000, 'first_home', 'vacant_land');
      expect(land400k.generalDuty).toBe(12_187);
      expect(land400k.dutyPayable).toBe(7_034);
      expect(land400k.concessionSavings).toBe(5_153);

      const land450k = calculateStampDutyResult('NSW', 450_000, 'first_home', 'vacant_land');
      expect(land450k.generalDuty).toBe(14_437);
      expect(land450k.dutyPayable).toBe(14_437);
      expect(land450k.concessionSavings).toBe(0);
    });

    it('enforces $20 minimum duty, $100 rounding units, and $3.87M+ premium tier', () => {
      const tiny = calculateStampDutyResult('NSW', 100, 'investor', 'established');
      expect(tiny.dutyPayable).toBe(20);

      const at1600 = calculateStampDutyResult('NSW', 1_600, 'owner_occupier', 'established');
      expect(at1600.dutyPayable).toBe(20);

      const at1700 = calculateStampDutyResult('NSW', 1_700, 'investor', 'established');
      expect(at1700.dutyPayable).toBe(21);

      const at387M = calculateStampDutyResult('NSW', 3_870_000, 'owner_occupier', 'established');
      expect(at387M.dutyPayable).toBe(194_137);

      const above387M = calculateStampDutyResult('NSW', 3_870_001, 'investor', 'established');
      expect(above387M.dutyPayable).toBe(194_144);

      const at4M = calculateStampDutyResult('NSW', 4_000_000, 'investor', 'established');
      expect(at4M.dutyPayable).toBe(203_237);
    });
  });

  describe('VIC Stamp Duty, FHB & PPR Concession', () => {
    it('calculates VIC FHB $600k exempt, $675k 50% taper ($17,785), and $750k+ full ($40,070)', () => {
      const at600k = calculateStampDutyResult('VIC', 600_000, 'first_home', 'established');
      expect(at600k.generalDuty).toBe(31_070);
      expect(at600k.dutyPayable).toBe(0);
      expect(at600k.concessionSavings).toBe(31_070);
      expect(at600k.isFullExemption).toBe(true);

      const at675k = calculateStampDutyResult('VIC', 675_000, 'first_home', 'new_home');
      expect(at675k.generalDuty).toBe(35_570);
      expect(at675k.dutyPayable).toBe(17_785);
      expect(at675k.concessionSavings).toBe(17_785);

      const at750k = calculateStampDutyResult('VIC', 750_000, 'first_home', 'vacant_land');
      expect(at750k.generalDuty).toBe(40_070);
      expect(at750k.dutyPayable).toBe(40_070);
      expect(at750k.concessionSavings).toBe(0);
    });

    it('applies VIC PPR concession <= $550k ($24,970 vs $28,070) and excludes vacant land', () => {
      const ppr550 = calculateStampDutyResult('VIC', 550_000, 'owner_occupier', 'established');
      expect(ppr550.generalDuty).toBe(28_070);
      expect(ppr550.dutyPayable).toBe(24_970);
      expect(ppr550.concessionSavings).toBe(3_100);
      expect(ppr550.concessionLabel).toContain('PPR');

      const pprVacant550 = calculateStampDutyResult('VIC', 550_000, 'owner_occupier', 'vacant_land');
      expect(pprVacant550.dutyPayable).toBe(28_070);
      expect(pprVacant550.concessionSavings).toBe(0);

      const overPprCap = calculateStampDutyResult('VIC', 550_001, 'owner_occupier', 'established');
      expect(overPprCap.dutyPayable).toBe(overPprCap.generalDuty);
      expect(overPprCap.concessionSavings).toBe(0);
    });

    it('calculates VIC $960k–$2M flat 5.5% tier and $2M+ $110k + 6.5% tier', () => {
      expect(calculateStampDutyResult('VIC', 960_000, 'investor', 'established').dutyPayable).toBe(
        52_670
      );
      expect(calculateStampDutyResult('VIC', 960_001, 'investor', 'established').dutyPayable).toBe(
        52_800
      );
      expect(calculateStampDutyResult('VIC', 1_500_000, 'investor', 'established').dutyPayable).toBe(
        82_500
      );
      expect(calculateStampDutyResult('VIC', 2_000_000, 'investor', 'established').dutyPayable).toBe(
        110_000
      );
      expect(calculateStampDutyResult('VIC', 2_500_000, 'investor', 'established').dutyPayable).toBe(
        142_500
      );
    });
  });

  describe('QLD Stamp Duty, Home Concession & May 2025+ FHB Rules', () => {
    it('maintains exact $7,175 Home Concession delta at $350k+ and excludes vacant land', () => {
      for (const price of [350_000, 540_000, 1_000_000, 1_500_000]) {
        const investor = calculateStampDutyResult('QLD', price, 'investor', 'established');
        const owner = calculateStampDutyResult('QLD', price, 'owner_occupier', 'established');
        expect(investor.dutyPayable - owner.dutyPayable).toBe(7_175);
        expect(owner.concessionSavings).toBe(7_175);
      }

      const ownerVacant = calculateStampDutyResult('QLD', 350_000, 'owner_occupier', 'vacant_land');
      expect(ownerVacant.dutyPayable).toBe(10_675);
      expect(ownerVacant.concessionSavings).toBe(0);
    });

    it('applies QLD FHB established rebate ($700k $0, $750k $10,925, $800k $21,850) and uncapped $0 for new home & vacant land', () => {
      const fhb700 = calculateStampDutyResult('QLD', 700_000, 'first_home', 'established');
      expect(fhb700.generalDuty).toBe(24_525);
      expect(fhb700.dutyPayable).toBe(0);
      expect(fhb700.isFullExemption).toBe(true);

      const fhb750 = calculateStampDutyResult('QLD', 750_000, 'first_home', 'established');
      expect(fhb750.generalDuty).toBe(26_775);
      expect(fhb750.dutyPayable).toBe(10_925);
      expect(fhb750.concessionSavings).toBe(15_850);

      const fhb800 = calculateStampDutyResult('QLD', 800_000, 'first_home', 'established');
      expect(fhb800.generalDuty).toBe(29_025);
      expect(fhb800.dutyPayable).toBe(21_850);
      expect(fhb800.concessionSavings).toBe(7_175);

      const newHomeUncapped = calculateStampDutyResult('QLD', 2_000_000, 'first_home', 'new_home');
      expect(newHomeUncapped.dutyPayable).toBe(0);
      expect(newHomeUncapped.isFullExemption).toBe(true);
      expect(newHomeUncapped.informationalNote).toContain('1 May 2025');

      const vacantUncapped = calculateStampDutyResult('QLD', 1_500_000, 'first_home', 'vacant_land');
      expect(vacantUncapped.dutyPayable).toBe(0);
      expect(vacantUncapped.isFullExemption).toBe(true);
      expect(vacantUncapped.informationalNote).toContain('1 May 2025');
    });
  });

  describe('WA Stamp Duty & Post-7 May 2026 FHOR', () => {
    it('calculates WA general brackets and FHOR established/new ($600k $0, $700k $16,150, $800k $32,300, >$800k general)', () => {
      expect(calculateStampDutyResult('WA', 120_000, 'investor', 'established').dutyPayable).toBe(2_280);
      expect(calculateStampDutyResult('WA', 360_000, 'investor', 'established').dutyPayable).toBe(11_115);
      expect(calculateStampDutyResult('WA', 725_000, 'investor', 'established').dutyPayable).toBe(28_453);

      const fhb600 = calculateStampDutyResult('WA', 600_000, 'first_home', 'established');
      expect(fhb600.generalDuty).toBe(22_515);
      expect(fhb600.dutyPayable).toBe(0);
      expect(fhb600.isFullExemption).toBe(true);

      const fhb700 = calculateStampDutyResult('WA', 700_000, 'first_home', 'new_home');
      expect(fhb700.generalDuty).toBe(27_265);
      expect(fhb700.dutyPayable).toBe(16_150);
      expect(fhb700.concessionSavings).toBe(11_115);

      const fhb800 = calculateStampDutyResult('WA', 800_000, 'first_home', 'established');
      expect(fhb800.generalDuty).toBe(32_316);
      expect(fhb800.dutyPayable).toBe(32_300);
      expect(fhb800.concessionSavings).toBe(16);

      const above800 = calculateStampDutyResult('WA', 800_001, 'first_home', 'established');
      expect(above800.dutyPayable).toBe(32_321);
      expect(above800.concessionSavings).toBe(0);
    });

    it('calculates WA FHOR vacant land thresholds ($450k $0, $500k $10,070, $550k $20,140, >$550k general)', () => {
      const land450 = calculateStampDutyResult('WA', 450_000, 'first_home', 'vacant_land');
      expect(land450.generalDuty).toBe(15_390);
      expect(land450.dutyPayable).toBe(0);

      const land500 = calculateStampDutyResult('WA', 500_000, 'first_home', 'vacant_land');
      expect(land500.generalDuty).toBe(17_765);
      expect(land500.dutyPayable).toBe(10_070);

      const land550 = calculateStampDutyResult('WA', 550_000, 'first_home', 'vacant_land');
      expect(land550.generalDuty).toBe(20_140);
      expect(land550.dutyPayable).toBe(20_140);

      const landAbove550 = calculateStampDutyResult('WA', 550_001, 'first_home', 'vacant_land');
      expect(landAbove550.dutyPayable).toBe(20_145);
      expect(landAbove550.concessionSavings).toBe(0);
    });
  });

  describe('SA Stamp Duty & FHB Relief', () => {
    it('calculates SA general ($500k $21,330, $1M $48,830), uncapped $0 for new home & land, and established note', () => {
      expect(calculateStampDutyResult('SA', 500_000, 'investor', 'established').dutyPayable).toBe(21_330);
      expect(calculateStampDutyResult('SA', 1_000_000, 'owner_occupier', 'established').dutyPayable).toBe(48_830);

      const newHome = calculateStampDutyResult('SA', 1_500_000, 'first_home', 'new_home');
      expect(newHome.dutyPayable).toBe(0);
      expect(newHome.isFullExemption).toBe(true);
      expect(newHome.informationalNote).toBeNull();

      const vacantLand = calculateStampDutyResult('SA', 900_000, 'first_home', 'vacant_land');
      expect(vacantLand.dutyPayable).toBe(0);
      expect(vacantLand.isFullExemption).toBe(true);

      const establishedFhb = calculateStampDutyResult('SA', 500_000, 'first_home', 'established');
      expect(establishedFhb.dutyPayable).toBe(21_330);
      expect(establishedFhb.concessionSavings).toBe(0);
      expect(establishedFhb.informationalNote).toContain('brand-new homes');
    });
  });

  describe('TAS Stamp Duty & Post-June 2026 FHB Rule', () => {
    it('calculates TAS general ($3k $50, $725k $27,810) and post-June 2026 FHB note with $20,000 FHOG', () => {
      expect(calculateStampDutyResult('TAS', 1_500, 'investor', 'established').dutyPayable).toBe(50);
      expect(calculateStampDutyResult('TAS', 3_000, 'investor', 'established').dutyPayable).toBe(50);
      expect(calculateStampDutyResult('TAS', 725_000, 'owner_occupier', 'established').dutyPayable).toBe(27_810);
      expect(calculateStampDutyResult('TAS', 1_000_000, 'investor', 'established').dutyPayable).toBe(40_185);

      for (const propType of ['established', 'new_home', 'vacant_land'] as const) {
        const fhb = calculateStampDutyResult('TAS', 725_000, 'first_home', propType);
        expect(fhb.dutyPayable).toBe(27_810);
        expect(fhb.concessionSavings).toBe(0);
        expect(fhb.informationalNote).toContain('$20,000 First Home Owner Grant');
      }
    });
  });

  describe('ACT Conveyance Duty, Owner-Occupier Delta & HBCS', () => {
    it('preserves $2,992 Owner-Occupier vs Investor delta across $300k..$1.455M (incl. vacant land), $1.455M+ flat 4.54%, and uncapped HBCS $0', () => {
      for (const price of [300_000, 750_000, 1_000_000, 1_455_000]) {
        const inv = calculateStampDutyResult('ACT', price, 'investor', 'established');
        const owner = calculateStampDutyResult('ACT', price, 'owner_occupier', 'established');
        expect(inv.dutyPayable - owner.dutyPayable).toBe(2_992);
      }

      const ownerLand = calculateStampDutyResult('ACT', 750_000, 'owner_occupier', 'vacant_land');
      expect(ownerLand.dutyPayable).toBe(19_208);
      expect(ownerLand.concessionSavings).toBe(2_992);

      const above1455Owner = calculateStampDutyResult('ACT', 1_455_100, 'owner_occupier', 'established');
      const above1455Inv = calculateStampDutyResult('ACT', 1_455_100, 'investor', 'established');
      expect(above1455Owner.dutyPayable).toBe(66_062);
      expect(above1455Inv.dutyPayable).toBe(66_062);

      const at2MInv = calculateStampDutyResult('ACT', 2_000_000, 'investor', 'established');
      expect(at2MInv.dutyPayable).toBe(90_800);

      for (const propType of ['established', 'new_home', 'vacant_land'] as const) {
        const fhb = calculateStampDutyResult('ACT', 2_000_000, 'first_home', propType);
        expect(fhb.dutyPayable).toBe(0);
        expect(fhb.isFullExemption).toBe(true);
        expect(fhb.concessionSavings).toBe(90_800);
      }
    });
  });

  describe('NT Quadratic Formula, Exact Flat-Tier Boundaries & FHB Notes', () => {
    it('evaluates NT quadratic formula ($500k -> $23,929, $525k boundary) and exact 4.95% / 5.75% / 5.95% flat tiers', () => {
      expect(calculateStampDutyResult('NT', 500_000, 'investor', 'established').dutyPayable).toBe(23_929);
      expect(calculateStampDutyResult('NT', 525_000, 'investor', 'established').dutyPayable).toBe(25_988);

      // Flat tier 1: >$525,000 to $3,000,000 @ 4.95%
      expect(calculateStampDutyResult('NT', 525_001, 'investor', 'established').dutyPayable).toBe(25_988);
      expect(calculateStampDutyResult('NT', 3_000_000, 'investor', 'established').dutyPayable).toBe(148_500);

      // Flat tier 2: >$3,000,000 to $5,000,000 @ 5.75%
      expect(calculateStampDutyResult('NT', 3_000_001, 'investor', 'established').dutyPayable).toBe(172_500);
      expect(calculateStampDutyResult('NT', 5_000_000, 'investor', 'established').dutyPayable).toBe(287_500);

      // Flat tier 3: >$5,000,000 @ 5.95%
      expect(calculateStampDutyResult('NT', 5_000_001, 'investor', 'established').dutyPayable).toBe(297_500);

      const fhbEst = calculateStampDutyResult('NT', 500_000, 'first_home', 'established');
      expect(fhbEst.dutyPayable).toBe(23_929);
      expect(fhbEst.informationalNote).toContain('HomeGrown Territory Grant');

      const fhbNew = calculateStampDutyResult('NT', 500_000, 'first_home', 'new_home');
      expect(fhbNew.informationalNote).toContain('House-and-Land Package Exemption');
    });
  });

  describe('LMI Tiers, First Home Guarantee & APRA +3.0% Serviceability', () => {
    it('calculates indicative LMI across <=80%, 85%, 90%, 95%, and >95% tiers', () => {
      expect(estimateIndicativeLmi(800_000, 1_000_000, false)).toBe(0);
      expect(estimateIndicativeLmi(850_000, 1_000_000, false)).toBe(9_350); // 1.1%
      expect(estimateIndicativeLmi(900_000, 1_000_000, false)).toBe(19_350); // 2.15%
      expect(estimateIndicativeLmi(950_000, 1_000_000, false)).toBe(34_675); // 3.65%
      expect(estimateIndicativeLmi(960_000, 1_000_000, false)).toBe(43_200); // 4.5% (>95%)
    });

    it('waives LMI via First Home Guarantee ONLY for first_home buyers with 80% < LVR <= 95%', () => {
      const fhbWaived = calculatePropertyPurchasePlan({
        state: 'NSW',
        buyerType: 'first_home',
        propertyPrice: 800_000,
        depositPercent: 10,
        useFirstHomeGuarantee: true
      });
      expect(fhbWaived.lvrPercent).toBe(90);
      expect(fhbWaived.estimatedLmi).toBe(0);
      expect(fhbWaived.lmiWaived).toBe(true);
      expect(fhbWaived.exceedsMaxLvr).toBe(false);
      expect(fhbWaived.totalLoanAmount).toBe(720_000);

      const fhb95Waived = calculatePropertyPurchasePlan({
        state: 'NSW',
        buyerType: 'first_home',
        propertyPrice: 800_000,
        depositPercent: 5,
        useFirstHomeGuarantee: true
      });
      expect(fhb95Waived.lvrPercent).toBe(95);
      expect(fhb95Waived.lmiWaived).toBe(true);
      expect(fhb95Waived.estimatedLmi).toBe(0);

      // >95% LVR (e.g. 97%) cannot be waived
      const fhb97Blocked = calculatePropertyPurchasePlan({
        state: 'NSW',
        buyerType: 'first_home',
        propertyPrice: 800_000,
        depositPercent: 3,
        useFirstHomeGuarantee: true
      });
      expect(fhb97Blocked.lvrPercent).toBe(97);
      expect(fhb97Blocked.exceedsMaxLvr).toBe(true);
      expect(fhb97Blocked.lmiWaived).toBe(false);
      expect(fhb97Blocked.estimatedLmi).toBe(Math.round(776_000 * 0.045));

      // Owner-occupier and investor cannot use First Home Guarantee
      for (const buyerType of ['owner_occupier', 'investor'] as const) {
        const nonFhb = calculatePropertyPurchasePlan({
          state: 'NSW',
          buyerType,
          propertyPrice: 800_000,
          depositPercent: 10,
          useFirstHomeGuarantee: true
        });
        expect(nonFhb.lmiWaived).toBe(false);
        expect(nonFhb.estimatedLmi).toBe(15_480);
      }

      // 80% LVR has no LMI to waive
      const at80Lvr = calculatePropertyPurchasePlan({
        state: 'NSW',
        buyerType: 'first_home',
        propertyPrice: 800_000,
        depositPercent: 20,
        useFirstHomeGuarantee: true
      });
      expect(at80Lvr.lmiWaived).toBe(false);
      expect(at80Lvr.estimatedLmi).toBe(0);
    });

    it('applies exact APRA +3.0% serviceability buffer to repayment and stressed net cashflow', () => {
      const plan = calculatePropertyPurchasePlan({
        state: 'NSW',
        buyerType: 'first_home',
        propertyPrice: 800_000,
        depositPercent: 20,
        interestRatePercent: 6.25,
        loanTermYears: 30,
        baselineNetCashflowMonthly: 5_000,
        savingsTargetMonthly: 1_500,
        baselineExpenses: [
          {
            id: 'x1',
            label: 'Rent / Mortgage',
            amount: 3_800,
            frequency: 'monthly',
            assignedTo: 'shared',
            category: 'Housing'
          },
          {
            id: 'x2',
            label: 'Utilities & Internet',
            amount: 400,
            frequency: 'monthly',
            assignedTo: 'shared',
            category: 'Housing'
          }
        ]
      });

      const expectedBaseRepay = calculateMonthlyMortgageRepayment(640_000, 6.25, 30);
      const expectedApraRepay = calculateMonthlyMortgageRepayment(
        640_000,
        6.25 + APRA_SERVICEABILITY_BUFFER_PERCENT,
        30
      );

      expect(plan.apraStressedRatePercent).toBeCloseTo(9.25, 10);
      expect(plan.monthlyRepayment).toBeCloseTo(expectedBaseRepay, 8);
      expect(plan.apraStressedMonthlyRepayment).toBeCloseTo(expectedApraRepay, 8);
      expect(plan.replacedHousingMonthly).toBe(3_800);
      expect(plan.monthlyHousingDelta).toBeCloseTo(expectedBaseRepay - 3_800, 8);
      expect(plan.projectedNetCashflowMonthly).toBeCloseTo(5_000 - (expectedBaseRepay - 3_800), 8);
      expect(plan.apraStressedNetCashflowMonthly).toBeCloseTo(5_000 - (expectedApraRepay - 3_800), 8);
    });
  });

  describe('Upfront Cash Gap, Buffer & Saving Timeline Guards', () => {
    it('computes cashGap, cashBufferRemaining, and monthsToSaveGap including <=0 and near-zero surplus guards', () => {
      // Sufficient cash: $200k saved vs $160k deposit + $0 duty + $3.5k costs = $163.5k
      const ready = calculatePropertyPurchasePlan({
        state: 'NSW',
        buyerType: 'first_home',
        propertyPrice: 800_000,
        depositPercent: 20,
        cashSaved: 200_000,
        upfrontPurchaseCosts: DEFAULT_UPFRONT_PURCHASE_COSTS,
        baselineNetCashflowMonthly: 2_500
      });
      expect(ready.totalUpfrontCashNeeded).toBe(163_500);
      expect(ready.cashGap).toBe(0);
      expect(ready.cashBufferRemaining).toBe(36_500);
      expect(ready.monthsToSaveGap).toBe(0);

      // Shortfall with positive surplus: $10k gap / $3,000/mo = ceil(3.33) = 4 mo
      const gap = calculatePropertyPurchasePlan({
        state: 'NSW',
        buyerType: 'first_home',
        propertyPrice: 800_000,
        depositPercent: 20,
        cashSaved: 153_500,
        upfrontPurchaseCosts: DEFAULT_UPFRONT_PURCHASE_COSTS,
        baselineNetCashflowMonthly: 3_000
      });
      expect(gap.cashGap).toBe(10_000);
      expect(gap.cashBufferRemaining).toBe(0);
      expect(gap.monthsToSaveGap).toBe(4);

      // Zero or negative surplus -> null
      for (const surplus of [0, -500]) {
        const noTimeline = calculatePropertyPurchasePlan({
          state: 'NSW',
          buyerType: 'first_home',
          propertyPrice: 800_000,
          depositPercent: 20,
          cashSaved: 100_000,
          baselineNetCashflowMonthly: surplus
        });
        expect(noTimeline.cashGap).toBe(63_500);
        expect(noTimeline.monthsToSaveGap).toBeNull();
      }

      // Near-zero positive surplus that overflows IEEE-754 division to Infinity -> null
      const nearZero = calculatePropertyPurchasePlan({
        state: 'NSW',
        buyerType: 'first_home',
        propertyPrice: 800_000,
        depositPercent: 20,
        cashSaved: 100_000,
        baselineNetCashflowMonthly: 1e-308
      });
      expect(nearZero.cashGap).toBe(63_500);
      expect(nearZero.monthsToSaveGap).toBeNull();
    });
  });

  describe('Replaced Housing & Scenario Expenses Builder', () => {
    const sampleExpenses: Expense[] = [
      { id: '1', label: 'Rent / Mortgage', amount: 3_800, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' },
      { id: '2', label: 'Utilities & Internet', amount: 400, frequency: 'monthly', assignedTo: 'shared', category: 'Housing' },
      { id: '3', label: 'Council Rates', amount: 2_400, frequency: 'annual', assignedTo: 'shared', category: 'Housing' },
      { id: '4', label: 'Current Home Loan', amount: 500, frequency: 'weekly', assignedTo: 'shared', category: 'Housing' },
      { id: '5', label: 'Equipment Rent', amount: 200, frequency: 'monthly', assignedTo: 'p1', category: 'Personal' }
    ];

    it('replaces Rent/Mortgage/Home Loan in Housing while keeping Utilities, Rates, and non-Housing expenses', () => {
      const replaced = calculateReplacedHousingMonthly(sampleExpenses);
      expect(replaced).toBeCloseTo(3_800 + (500 * 52) / 12, 8);

      const fhbExpenses = buildPropertyScenarioExpenses(
        sampleExpenses,
        4_123.4,
        'first_home',
        '  NSW Home Loan  '
      );
      expect(fhbExpenses.map((e) => e.label)).toEqual([
        'Utilities & Internet',
        'Council Rates',
        'Equipment Rent',
        'NSW Home Loan'
      ]);
      expect(fhbExpenses[fhbExpenses.length - 1]).toMatchObject({
        label: 'NSW Home Loan',
        amount: 4_123,
        frequency: 'monthly',
        assignedTo: 'shared',
        category: 'Housing'
      });
    });

    it('preserves ALL baseline expenses including existing rent/mortgage for investor mode', () => {
      const invExpenses = buildPropertyScenarioExpenses(
        sampleExpenses,
        3_500,
        'investor',
        'QLD Investment Loan'
      );
      expect(invExpenses).toHaveLength(sampleExpenses.length + 1);
      expect(invExpenses.some((e) => e.label === 'Rent / Mortgage')).toBe(true);
      expect(invExpenses.some((e) => e.label === 'Utilities & Internet')).toBe(true);
      expect(invExpenses[invExpenses.length - 1].label).toBe('QLD Investment Loan');
    });

    it('handles null/empty expenses and blank labels safely', () => {
      expect(calculateReplacedHousingMonthly(null)).toBe(0);
      expect(calculateReplacedHousingMonthly(undefined)).toBe(0);
      const built = buildPropertyScenarioExpenses(null, Number.NaN, 'owner_occupier', '   ');
      expect(built).toHaveLength(1);
      expect(built[0].label).toBe('New Mortgage (P&I)');
      expect(built[0].amount).toBe(0);
    });
  });

  describe('Malformed & Adversarial Inputs Defense', () => {
    it('never produces NaN, Infinity, or crashes for 0, negative, NaN, Infinity, null, undefined, boolean, or unknown enum inputs', () => {
      const badValues: unknown[] = [
        0,
        -1_000,
        Number.NaN,
        Number.POSITIVE_INFINITY,
        Number.NEGATIVE_INFINITY,
        null,
        undefined,
        true,
        false,
        ''
      ];

      for (const val of badValues) {
        const plan = calculatePropertyPurchasePlan({
          state: 'UNKNOWN' as unknown as AustralianState,
          buyerType: 'alien' as unknown as 'first_home',
          propertyType: 'spaceship' as unknown as 'established',
          propertyPrice: val as number,
          depositPercent: val as number,
          cashSaved: val as number,
          interestRatePercent: val as number,
          loanTermYears: val as number,
          upfrontPurchaseCosts: val as number,
          baselineNetCashflowMonthly: val as number,
          savingsTargetMonthly: val as number
        });

        expect(plan.state).toBe('NSW');
        expect(plan.buyerType).toBe('first_home');
        expect(plan.propertyType).toBe('established');

        for (const [key, fieldVal] of Object.entries(plan)) {
          if (typeof fieldVal === 'number') {
            expect(Number.isFinite(fieldVal), `Field ${key} must be finite`).toBe(true);
          }
        }
        expect(plan.stampDuty.dutyPayable).toBeGreaterThanOrEqual(0);
        expect(Number.isFinite(plan.stampDuty.effectiveDutyRatePercent)).toBe(true);
      }

      const zeroPrice = calculatePropertyPurchasePlan({ propertyPrice: 0 });
      expect(zeroPrice.propertyPrice).toBe(0);
      expect(zeroPrice.stampDuty.dutyPayable).toBe(0);
      expect(zeroPrice.stampDuty.concessionLabel).toBe('Enter property price');
      expect(zeroPrice.lvrPercent).toBe(0);
      expect(zeroPrice.monthlyRepayment).toBe(0);
    });
  });
});

function calculateStampDutyResult(
  state: AustralianState,
  propertyPrice: number,
  buyerType: 'first_home' | 'owner_occupier' | 'investor',
  propertyType: 'established' | 'new_home' | 'vacant_land'
) {
  return calculatePropertyPurchasePlan({
    state,
    propertyPrice,
    buyerType,
    propertyType
  }).stampDuty;
}
