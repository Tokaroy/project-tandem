export type Frequency = 'weekly' | 'fortnightly' | 'monthly' | 'annual';

export type ExpenseCategory =
  | 'Housing'
  | 'Living'
  | 'Transport'
  | 'Personal'
  | 'Insurance'
  | 'Debt'
  | 'Childcare'
  | 'General';

export type AssignedTo = 'shared' | 'p1' | 'p2';

export type SuperMode = 'rate' | 'fixed';

export type ActiveTab = 'overview' | 'income' | 'expenses' | 'scenario';

export interface ExtraIncome {
  id: string;
  label: string;
  amount: number;
  frequency: Frequency | string;
}

export interface Partner {
  id: string;
  name: string;
  initials: string;
  salary: number;
  salaryFrequency: Frequency | string;
  superMode: SuperMode;
  superRate: number;
  superFixedAmount: number;
  superFixedFrequency: Frequency | string;
  hasHecsHelpDebt: boolean;
  salarySacrificeAmount: number;
  salarySacrificeFrequency: Frequency | string;
  taxDeductionsAnnual: number;
  extraIncomes: ExtraIncome[];
}

export interface Expense {
  id: string;
  label: string;
  amount: number;
  frequency: Frequency | string;
  assignedTo: AssignedTo | string;
  category: ExpenseCategory | string;
}

export interface ScenarioIncomeOverride {
  salary: number | null;
  salaryPercent: number;
}

export interface ScenarioIncomeOverrides {
  p1: ScenarioIncomeOverride;
  p2: ScenarioIncomeOverride;
}

export interface ScenarioConfig {
  id: string;
  name: string;
  presetKey: string;
  incomeOverrides: ScenarioIncomeOverrides;
  expensesOverride: Expense[] | null;
  savingsTargetMonthly: number;
}

export interface ClosedMonthRecord {
  monthKey: string; // 'YYYY-MM'
  closedAt: string; // ISO string
  netCashflowMonthly: number;
  savingsTargetMonthly: number;
  savedAmount: number;
  hitTarget: boolean;
}

export interface AppState {
  schemaVersion: number;
  partners: Partner[];
  expenses: Expense[];
  savingsTargetMonthly: number;
  scenarioMode: boolean;
  activeScenarioId: string | null;
  scenarios: ScenarioConfig[];
  closedMonths: ClosedMonthRecord[];
  onboardingCompleted: boolean;
}

export type PartnerInput = Partial<Partner>;
export type ExpenseInput = Partial<Expense>;

export type ScenarioIncomeOverridesInput = Partial<{
  p1?: Partial<ScenarioIncomeOverride>;
  p2?: Partial<ScenarioIncomeOverride>;
}>;

export type ScenarioConfigInput = Partial<
  Omit<ScenarioConfig, 'incomeOverrides' | 'expensesOverride'>
> & {
  incomeOverrides?: ScenarioIncomeOverridesInput | null;
  expensesOverride?: ExpenseInput[] | null;
};

export type LegacyAppStateInput = Partial<
  Omit<AppState, 'partners' | 'expenses' | 'scenarios' | 'closedMonths'>
> & {
  partners?: PartnerInput[];
  expenses?: ExpenseInput[];
  scenarios?: ScenarioConfigInput[];
  scenario?: ScenarioConfigInput | null;
  closedMonths?: Array<Partial<ClosedMonthRecord> | null | undefined>;
};

export interface TaxBracket {
  min: number;
  max: number;
  rate: number;
  baseTax: number;
}

export type HecsBracketMode = 'marginal' | 'total';

export interface HecsBracket {
  min: number;
  max: number;
  rate: number;
  baseRepayment: number;
  mode: HecsBracketMode;
}

export interface AtoTaxConfig {
  financialYearLabel: string;
  sourceName: string;
  sourceUrl: string;
  hecsSourceUrl: string;
  superCapSourceUrl: string;
  lastVerifiedDate: string;
  defaultSuperGuaranteeRate: number;
  medicareLevyRate: number;
  taxBrackets: TaxBracket[];
  superConcessionalTaxRate: number;
  superConcessionalCapAnnual: number;
  hecsHelpBrackets: HecsBracket[];
  disclaimer: string;
}

export interface TaxAndLevyResult {
  incomeTax: number;
  medicareLevy: number;
  totalTaxAndLevy: number;
  effectiveTaxRate: number;
}

export interface HecsRepaymentResult {
  repaymentAnnual: number;
  ratePercent: number;
  marginalRatePercent: number;
}

export interface PartnerPosition {
  id: string;
  name: string;
  initials: string;
  primarySalaryAnnual: number;
  primarySalaryMonthly: number;
  superAnnual: number;
  superMonthly: number;
  superGuaranteeAnnual: number;
  superGuaranteeMonthly: number;
  salarySacrificeAnnual: number;
  salarySacrificeMonthly: number;
  taxDeductionsAnnual: number;
  taxDeductionsMonthly: number;
  hasHecsHelpDebt: boolean;
  hecsRepaymentAnnual: number;
  hecsRepaymentMonthly: number;
  hecsRatePercent: number;
  extraIncomesAnnual: number;
  extraIncomesMonthly: number;
  taxableIncomeAnnual: number;
  taxableIncomeMonthly: number;
  totalTaxAnnual: number;
  totalTaxMonthly: number;
  incomeTaxAnnual: number;
  medicareLevyAnnual: number;
  effectiveTaxRate: number;
  spendableIncomeAnnual: number;
  spendableIncomeMonthly: number;
}

export interface HouseholdSnapshot {
  id?: string;
  name?: string;
  presetKey?: string;
  p1: PartnerPosition | null;
  p2: PartnerPosition | null;
  combinedUsableMonthly: number;
  combinedUsableAnnual: number;
  totalSuperMonthly: number;
  totalExpensesMonthly: number;
  p1ExpensesMonthly: number;
  p2ExpensesMonthly: number;
  sharedExpensesMonthly: number;
  netCashflowMonthly: number;
  netAfterSavingsMonthly: number;
  p1NetMonthly: number;
  p2NetMonthly: number;
  savingsTargetMonthly?: number;
  expenses?: Expense[];
}

export interface ScenarioDeltas {
  combinedUsableMonthly: number;
  totalExpensesMonthly: number;
  netCashflowMonthly: number;
  netAfterSavingsMonthly: number;
  p1NetMonthly: number;
  p2NetMonthly: number;
  totalSuperMonthly: number;
}

export interface CalculatedScenarioEntry {
  id: string;
  name: string;
  presetKey: string;
  rawConfig: ScenarioConfig;
  result: HouseholdSnapshot;
  deltas: ScenarioDeltas;
}

export interface HouseholdCalculationResult {
  baseline: HouseholdSnapshot;
  scenario: HouseholdSnapshot | null;
  deltas: ScenarioDeltas | null;
  multiScenarios: CalculatedScenarioEntry[];
  activeScenarioId: string | null;
  scenarioMode?: boolean;
}

export interface ExpenseTypeSummary {
  totalMonthly: number;
  fixedMonthly: number;
  flexibleMonthly: number;
  fixedRatio: number;
  flexibleRatio: number;
}

export interface MarginalBracketInfo {
  ratePercent: number;
  rateLabel: string;
  nextThreshold: number | null;
  distanceToNext: number;
}

export interface PartnerEquityParity {
  p1EquityPct: number;
  p2EquityPct: number;
}

export interface FiveYearWealthProjection {
  netSurplus5Yr: number;
  super5YrCompound: number;
  total5YrWealth: number;
  liquidSharePct: number;
  superSharePct: number;
}

export interface CalendarMonthContext {
  monthKey: string;
  currentMonthName: string;
  nextMonthName: string;
  currentYear: number;
}

export interface ContextualInsight {
  topLabel: string | null;
  topCategory: string | null;
  topMonthly: number;
  sharePercent: number;
  stressRiseMonthly: number;
  clearsTargetAfterRise: boolean;
  shortfallMonthly: number;
  headline: string;
  canModel: boolean;
}

export interface CloseoutMetrics {
  monthsOnTarget: number;
  totalClosedMonths: number;
  ytdSaved: number;
  isCurrentMonthClosed: boolean;
}

export interface MortgageStressInput {
  loanBalance: number;
  currentRatePercent: number;
  rateHikePercent: number;
  remainingYears: number;
  baselineNetCashflowMonthly: number;
  savingsTargetMonthly: number;
}

export interface MortgageStressResult {
  loanBalance: number;
  currentRatePercent: number;
  rateHikePercent: number;
  stressedRatePercent: number;
  remainingYears: number;
  baseMonthlyRepayment: number;
  stressedMonthlyRepayment: number;
  monthlyIncrease: number;
  annualIncrease: number;
  stressedNetCashflowMonthly: number;
  clearsSavingsTarget: boolean;
  shortfallMonthly: number;
}

export interface MortgageStressLadderPoint {
  rateHikePercent: number;
  stressedRatePercent: number;
  monthlyIncrease: number;
  stressedNetCashflowMonthly: number;
  clearsSavingsTarget: boolean;
}

export interface HouseholdInsights {
  expenseSummary: ExpenseTypeSummary;
  p1Bracket: MarginalBracketInfo;
  p2Bracket: MarginalBracketInfo;
  runwayMonths: string;
  equity: PartnerEquityParity;
  wealth: FiveYearWealthProjection;
}

export interface BackupParseResult {
  success: boolean;
  state?: AppState;
  error?: string;
}

export interface BackupValidationResult {
  valid: boolean;
  state?: AppState;
  error?: string;
}

export interface SuperSacrificeSimulationInput {
  partner: Partial<Partner> | null | undefined;
  proposedSacrificeMonthly: number;
  annualReturnRate?: number;
  years?: number;
}

export interface SuperSacrificeSimulationResult {
  partnerName: string;
  currentSacrificeMonthly: number;
  proposedSacrificeMonthly: number;
  proposedSacrificeAnnual: number;
  employerSgAnnual: number;
  concessionalCapAnnual: number;
  totalConcessionalAnnual: number;
  remainingCapBeforeSacrificeAnnual: number;
  remainingCapAfterSacrificeAnnual: number;
  capExcessAnnual: number;
  exceedsCap: boolean;
  capUsagePercent: number;
  maxRecommendedMonthly: number;
  annualIncomeTaxSaved: number;
  annualSuperFundTax: number;
  netAnnualTaxAdvantage: number;
  monthlyTakeHomeCostVsZero: number;
  monthlyNetSuperBoostVsZero: number;
  monthlyTakeHomeDeltaVsCurrent: number;
  monthlyNetSuperDeltaVsCurrent: number;
  hecsUnchanged: boolean;
  hecsRepaymentAnnual: number;
  fiveYearExtraSuperWealth: number;
  effectiveTaxSavingPercent: number;
}

export type AustralianState = 'NSW' | 'VIC' | 'QLD' | 'WA' | 'SA' | 'TAS' | 'ACT' | 'NT';

export type PropertyBuyerType = 'first_home' | 'owner_occupier' | 'investor';

export type PropertyType = 'established' | 'new_home' | 'vacant_land';

export interface StampDutyBracket {
  min: number;
  max: number;
  baseDuty: number;
  ratePer100: number;
  mode?: 'marginal' | 'total';
}

export type FhbConcessionMode =
  | 'none'
  | 'full_exempt'
  | 'taper_duties_act'
  | 'taper_proportional'
  | 'qld_rebate'
  | 'wa_concessional_rate';

export interface FhbConcessionRule {
  mode: FhbConcessionMode;
  exemptionCap?: number;
  concessionCap?: number;
  concessionalRatePer100?: number;
  maxRebate?: number;
  label: string;
  note?: string;
}

export interface NtStampDutyFlatTier {
  min: number;
  max: number;
  ratePercent: number;
}

export interface NtStampDutyFormula {
  maxValue: number;
  quadCoeff: number;
  linearCoeff: number;
  flatTiers: NtStampDutyFlatTier[];
}

export interface StateStampDutyConfig {
  code: AustralianState;
  name: string;
  revenueOfficeName: string;
  sourceUrl: string;
  effectiveLabel: string;
  roundingUnit: 1 | 100;
  minDuty: number;
  generalBrackets: StampDutyBracket[];
  ownerOccupierBrackets?: StampDutyBracket[];
  ownerOccupierMaxValue?: number;
  ownerOccupierLabel?: string;
  ownerOccupierAppliesToVacantLand?: boolean;
  fhbRules: Record<PropertyType, FhbConcessionRule>;
  ntFormula?: NtStampDutyFormula;
}

export interface StampDutyInput {
  state: AustralianState;
  propertyPrice: number;
  buyerType: PropertyBuyerType;
  propertyType: PropertyType;
}

export interface StampDutyResult {
  state: AustralianState;
  propertyPrice: number;
  buyerType: PropertyBuyerType;
  propertyType: PropertyType;
  generalDuty: number;
  dutyPayable: number;
  concessionSavings: number;
  effectiveDutyRatePercent: number;
  isFullExemption: boolean;
  concessionLabel: string;
  informationalNote: string | null;
  revenueOfficeName: string;
  sourceUrl: string;
}

export interface IndicativeLmiTier {
  maxLvrPercent: number;
  ratePercentOfLoan: number;
  exceedsMaxLvr?: boolean;
}

export interface PropertyPurchaseInput {
  state: AustralianState;
  buyerType: PropertyBuyerType;
  propertyType: PropertyType;
  propertyPrice: number;
  depositPercent: number;
  cashSaved: number;
  interestRatePercent: number;
  loanTermYears: number;
  upfrontPurchaseCosts: number;
  useFirstHomeGuarantee: boolean;
  baselineNetCashflowMonthly: number;
  savingsTargetMonthly: number;
  baselineExpenses: Expense[];
}

export interface PropertyPurchasePlanResult {
  state: AustralianState;
  buyerType: PropertyBuyerType;
  propertyType: PropertyType;
  propertyPrice: number;
  depositPercent: number;
  depositAmount: number;
  baseLoanAmount: number;
  lvrPercent: number;
  estimatedLmi: number;
  lmiWaived: boolean;
  exceedsMaxLvr: boolean;
  totalLoanAmount: number;
  stampDuty: StampDutyResult;
  upfrontPurchaseCosts: number;
  totalUpfrontCashNeeded: number;
  cashSaved: number;
  cashGap: number;
  cashBufferRemaining: number;
  monthsToSaveGap: number | null;
  interestRatePercent: number;
  loanTermYears: number;
  monthlyRepayment: number;
  apraStressedRatePercent: number;
  apraStressedMonthlyRepayment: number;
  replacedHousingMonthly: number;
  monthlyHousingDelta: number;
  projectedNetCashflowMonthly: number;
  apraStressedNetCashflowMonthly: number;
  clearsSavingsTarget: boolean;
  shortfallMonthly: number;
}
