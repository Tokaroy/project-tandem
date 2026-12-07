import { useState, useMemo, useCallback, useRef } from 'react';
import { annualiseAmount, calculateHousehold } from './domain/calculator.ts';
import { resolveActiveScenario, type ScenarioSnapshotInput } from './domain/scenarios.ts';
import type { ActiveTab, ClosedMonthRecord, ContextualInsight, Partner } from './domain/types.ts';
import { useHouseholdStore } from './state/useHouseholdStore.ts';
import { formatMoney } from './utils/formatters.ts';

import { DesktopSidebar } from './ui/DesktopSidebar.tsx';
import { NavTabs } from './ui/NavTabs.tsx';
import { CelebrationToast, type CelebrationToastData } from './ui/CelebrationToast.tsx';
import { HeroDashboard } from './features/overview/HeroDashboard.tsx';
import { OnboardingRevealModal } from './features/onboarding/OnboardingRevealModal.tsx';
import { IncomeSection, type IncomeSubView } from './features/income/IncomeSection.tsx';
import { ExpenseSection } from './features/expenses/ExpenseSection.tsx';
import { ScenarioEngine, type ScenarioToolTab } from './features/scenarios/ScenarioEngine.tsx';
import { AssumptionsModal } from './features/modals/AssumptionsModal.tsx';
import { ExportModal } from './features/modals/ExportModal.tsx';
import FeedbackModal from './features/modals/FeedbackModal.tsx';
import { AboutModal } from './features/modals/AboutModal.tsx';

export default function App() {
  const { state: appState, actions } = useHouseholdStore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [incomeSubView, setIncomeSubView] = useState<IncomeSubView>('salaries');
  const [scenarioToolTab, setScenarioToolTab] = useState<ScenarioToolTab>('life');
  const [isAssumptionsModalOpen, setIsAssumptionsModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);
  const [isAboutModalOpen, setIsAboutModalOpen] = useState(false);
  const [isOnboardingOpen, setIsOnboardingOpen] = useState(false);
  const [celebrationToast, setCelebrationToast] = useState<CelebrationToastData | null>(null);
  const toastCounterRef = useRef(0);

  const showCelebration = useCallback((title: string, detail?: string) => {
    toastCounterRef.current += 1;
    setCelebrationToast({ id: toastCounterRef.current, title, detail });
  }, []);

  const dismissCelebration = useCallback(() => {
    setCelebrationToast(null);
  }, []);

  // Recalculate household calculations live on every state change
  const calculatedData = useMemo(() => {
    return calculateHousehold(appState);
  }, [appState]);

  const handleToggleScenario = useCallback(() => {
    const willEnable = !appState.scenarioMode;
    actions.toggleScenarioMode();
    if (willEnable) {
      setActiveTab('scenario');
    }
  }, [appState.scenarioMode, actions]);

  const handleAddScenario = useCallback(
    (name = 'Custom Scenario', snapshot: ScenarioSnapshotInput | null = null) => {
      actions.addScenario(name, snapshot);
      setActiveTab('scenario');
      showCelebration('Scenario locked in', `${name} is ready to compare side-by-side.`);
    },
    [actions, showCelebration]
  );

  const handleUpdatePartners = useCallback(
    (nextPartners: Partner[]) => {
      const prevSacrificeAnnual = appState.partners.reduce(
        (sum, p) => sum + annualiseAmount(p?.salarySacrificeAmount, p?.salarySacrificeFrequency),
        0
      );
      const nextSacrificeAnnual = Array.isArray(nextPartners)
        ? nextPartners.reduce(
            (sum, p) =>
              sum + annualiseAmount(p?.salarySacrificeAmount, p?.salarySacrificeFrequency),
            0
          )
        : prevSacrificeAnnual;

      actions.updatePartners(nextPartners);

      if (nextSacrificeAnnual > prevSacrificeAnnual) {
        const deltaAnnual = Math.round(nextSacrificeAnnual - prevSacrificeAnnual);
        showCelebration(
          'Super estimate updated',
          `+${formatMoney(deltaAnnual)}/yr pre-tax super modelled.`
        );
      }
    },
    [actions, appState.partners, showCelebration]
  );

  const handleNavigateTab = useCallback((tab: ActiveTab, subView?: string) => {
    if (tab === 'income') {
      setIncomeSubView(subView === 'super' ? 'super' : 'salaries');
    } else if (tab === 'scenario') {
      if (subView === 'mortgage' || subView === 'property' || subView === 'life') {
        setScenarioToolTab(subView);
      } else {
        setScenarioToolTab('life');
      }
    }
    setActiveTab(tab);
  }, []);

  const handleCloseMonth = useCallback(
    (record: ClosedMonthRecord) => {
      actions.closeMonth(record);
      if (record.hitTarget && record.savedAmount > 0) {
        showCelebration(
          'Month closed on target',
          `${formatMoney(record.savedAmount)} banked toward your household goal.`
        );
      }
    },
    [actions, showCelebration]
  );

  const handleCompleteOnboarding = useCallback(
    (payload: { partners: Partner[]; savingsTargetMonthly: number }) => {
      actions.completeOnboarding(payload);
      setIsOnboardingOpen(false);
      showCelebration('Household personalised', 'Your monthly freedom number is live.');
    },
    [actions, showCelebration]
  );

  const handleSkipOnboarding = useCallback(() => {
    actions.completeOnboarding();
    setIsOnboardingOpen(false);
  }, [actions]);

  const handleSavingsTargetChange = useCallback(
    (nextTarget: number) => {
      if (appState.scenarioMode) {
        actions.updateActiveScenario({ savingsTargetMonthly: nextTarget });
      } else {
        actions.setSavingsTarget(nextTarget);
      }
    },
    [appState.scenarioMode, actions]
  );

  const activeScenarioRaw = useMemo(() => resolveActiveScenario(appState), [appState]);

  const dashboardExpenses =
    appState.scenarioMode && Array.isArray(activeScenarioRaw?.expensesOverride)
      ? activeScenarioRaw.expensesOverride
      : appState.expenses;
  const dashboardSavingsTarget =
    appState.scenarioMode && activeScenarioRaw?.savingsTargetMonthly !== undefined
      ? activeScenarioRaw.savingsTargetMonthly
      : appState.savingsTargetMonthly;

  const handleModelStressTest = useCallback(
    (insight: ContextualInsight) => {
      const stressLabel = insight.topLabel || 'Expense';
      const rise = Math.max(0, Math.round(insight.stressRiseMonthly || 500));
      const baseIncomeOverrides =
        appState.scenarioMode && activeScenarioRaw?.incomeOverrides
          ? activeScenarioRaw.incomeOverrides
          : {
              p1: { salary: null, salaryPercent: 100 },
              p2: { salary: null, salaryPercent: 100 }
            };
      handleAddScenario(`${stressLabel} +$${rise}/mo`, {
        presetKey: 'stress_test',
        incomeOverrides: baseIncomeOverrides,
        expensesOverride: [
          ...dashboardExpenses,
          {
            id: `stress_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            label: `${stressLabel} Stress Test (+$${rise}/mo)`,
            amount: rise,
            frequency: 'monthly',
            assignedTo: 'shared',
            category: insight.topCategory || 'Housing'
          }
        ],
        savingsTargetMonthly: dashboardSavingsTarget
      });
    },
    [
      appState.scenarioMode,
      activeScenarioRaw,
      dashboardExpenses,
      dashboardSavingsTarget,
      handleAddScenario
    ]
  );

  return (
    <div className="app-shell">
      {/* Desktop Left Sidebar Rail */}
      <DesktopSidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        partners={appState.partners}
        onOpenOnboarding={() => setIsOnboardingOpen(true)}
        onOpenExport={() => setIsExportModalOpen(true)}
        onOpenAssumptions={() => setIsAssumptionsModalOpen(true)}
        onOpenFeedback={() => setIsFeedbackModalOpen(true)}
        onOpenAbout={() => setIsAboutModalOpen(true)}
      />

      {/* Main App Content Area */}
      <main className="main-content-layout">
        {/* Overview / Month Tab */}
        {activeTab === 'overview' && (
          <HeroDashboard
            data={calculatedData}
            scenarioMode={appState.scenarioMode}
            onboardingCompleted={appState.onboardingCompleted}
            savingsTargetMonthly={dashboardSavingsTarget}
            baselineSavingsTarget={appState.savingsTargetMonthly}
            onSavingsChange={handleSavingsTargetChange}
            expenses={dashboardExpenses}
            partners={appState.partners}
            scenarios={appState.scenarios}
            closedMonths={appState.closedMonths}
            onCloseMonth={handleCloseMonth}
            onModelStressTest={handleModelStressTest}
            onNavigateTab={handleNavigateTab}
            onOpenOnboarding={() => setIsOnboardingOpen(true)}
            onSkipOnboarding={handleSkipOnboarding}
            onOpenExport={() => setIsExportModalOpen(true)}
            onOpenAssumptions={() => setIsAssumptionsModalOpen(true)}
            onOpenFeedback={() => setIsFeedbackModalOpen(true)}
            onOpenAbout={() => setIsAboutModalOpen(true)}
          />
        )}

        {/* Expenses / Spending Tab */}
        {activeTab === 'expenses' && (
          <ExpenseSection
            expenses={appState.expenses}
            onUpdateExpenses={actions.updateExpenses}
            partners={appState.partners}
          />
        )}

        {/* Income Tab */}
        {activeTab === 'income' && (
          <IncomeSection
            partners={appState.partners}
            onUpdatePartner={handleUpdatePartners}
            calculatedData={calculatedData}
            activeSubView={incomeSubView}
            onSubViewChange={setIncomeSubView}
          />
        )}

        {/* What-If Scenario Tab */}
        {activeTab === 'scenario' && (
          <ScenarioEngine
            scenarioMode={appState.scenarioMode}
            onToggleScenario={handleToggleScenario}
            scenarioData={{
              baseline: calculatedData.baseline,
              scenario: calculatedData.scenario,
              deltas: calculatedData.deltas,
              multiScenarios: calculatedData.multiScenarios,
              activeScenarioId: appState.activeScenarioId || calculatedData.activeScenarioId
            }}
            onUpdateScenario={actions.updateActiveScenario}
            onAddScenario={handleAddScenario}
            onDeleteScenario={actions.deleteScenario}
            onSelectScenario={actions.selectScenario}
            partners={appState.partners}
            baselineExpenses={appState.expenses}
            activeToolTab={scenarioToolTab}
            onToolTabChange={setScenarioToolTab}
          />
        )}
      </main>

      {/* Mobile Floating 56px Frosted Navigation Pill Bar */}
      <NavTabs activeTab={activeTab} onTabChange={setActiveTab} />

      {/* Quantified Progress Win Toast */}
      <CelebrationToast toast={celebrationToast} onDismiss={dismissCelebration} />

      {/* Modals & Tools */}
      <OnboardingRevealModal
        isOpen={isOnboardingOpen}
        appState={appState}
        onComplete={handleCompleteOnboarding}
        onSkip={handleSkipOnboarding}
        onClose={() => setIsOnboardingOpen(false)}
      />

      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        appState={appState}
        calculatedData={calculatedData}
        onImportState={actions.importState}
      />

      <AssumptionsModal
        isOpen={isAssumptionsModalOpen}
        onClose={() => setIsAssumptionsModalOpen(false)}
      />

      <FeedbackModal
        isOpen={isFeedbackModalOpen}
        onClose={() => setIsFeedbackModalOpen(false)}
      />

      <AboutModal
        isOpen={isAboutModalOpen}
        onClose={() => setIsAboutModalOpen(false)}
        onOpenFeedback={() => {
          setIsAboutModalOpen(false);
          setIsFeedbackModalOpen(true);
        }}
      />
    </div>
  );
}
