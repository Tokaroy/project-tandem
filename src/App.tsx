import { useState, useMemo, useCallback } from 'react';
import { calculateHousehold } from './domain/calculator.ts';
import { resolveActiveScenario, type ScenarioSnapshotInput } from './domain/scenarios.ts';
import type { ActiveTab } from './domain/types.ts';
import { useHouseholdStore } from './state/useHouseholdStore.ts';
import { useTrialState } from './state/useTrialState.ts';

import { DesktopSidebar } from './ui/DesktopSidebar.tsx';
import { NavTabs } from './ui/NavTabs.tsx';
import { HeroDashboard } from './features/overview/HeroDashboard.tsx';
import { IncomeSection } from './features/income/IncomeSection.tsx';
import { ExpenseSection } from './features/expenses/ExpenseSection.tsx';
import { ScenarioEngine } from './features/scenarios/ScenarioEngine.tsx';
import { AssumptionsModal } from './features/modals/AssumptionsModal.tsx';
import { ExportModal } from './features/modals/ExportModal.tsx';
import FeedbackModal from './features/modals/FeedbackModal.tsx';
import { PaywallModal } from './features/modals/PaywallModal.tsx';

export default function App() {
  const { state: appState, actions } = useHouseholdStore();
  const [activeTab, setActiveTab] = useState<ActiveTab>('overview');
  const [isAssumptionsModalOpen, setIsAssumptionsModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);

  // 14-Day Free Trial State
  const trialState = useTrialState();
  const [isPaywallExplicitlyOpen, setIsPaywallExplicitlyOpen] = useState(false);
  const [dismissedExpiredSession, setDismissedExpiredSession] = useState(false);

  const isPaywallVisible =
    isPaywallExplicitlyOpen || (trialState.isExpired && !dismissedExpiredSession);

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
    },
    [actions]
  );

  const handleClosePaywall = useCallback(() => {
    setIsPaywallExplicitlyOpen(false);
    if (trialState.isExpired) {
      setDismissedExpiredSession(true);
    }
  }, [trialState.isExpired]);

  const activeScenarioRaw = useMemo(() => resolveActiveScenario(appState), [appState]);

  const dashboardExpenses =
    appState.scenarioMode && Array.isArray(activeScenarioRaw?.expensesOverride)
      ? activeScenarioRaw.expensesOverride
      : appState.expenses;
  const dashboardSavingsTarget =
    appState.scenarioMode && activeScenarioRaw?.savingsTargetMonthly !== undefined
      ? activeScenarioRaw.savingsTargetMonthly
      : appState.savingsTargetMonthly;

  return (
    <div className="app-shell">
      {/* Desktop Left Sidebar Rail */}
      <DesktopSidebar
        activeTab={activeTab}
        onTabChange={setActiveTab}
        partners={appState.partners}
        trialDaysLeft={trialState.daysRemaining}
        onOpenExport={() => setIsExportModalOpen(true)}
        onOpenAssumptions={() => setIsAssumptionsModalOpen(true)}
        onOpenFeedback={() => setIsFeedbackModalOpen(true)}
        onOpenPaywall={() => setIsPaywallExplicitlyOpen(true)}
      />

      {/* Main App Content Area */}
      <main className="main-content-layout">
        {/* Overview / Month Tab */}
        {activeTab === 'overview' && (
          <HeroDashboard
            data={calculatedData}
            scenarioMode={appState.scenarioMode}
            savingsTargetMonthly={dashboardSavingsTarget}
            onSavingsChange={actions.setSavingsTarget}
            expenses={dashboardExpenses}
            onOpenExport={() => setIsExportModalOpen(true)}
            onOpenAssumptions={() => setIsAssumptionsModalOpen(true)}
            onOpenFeedback={() => setIsFeedbackModalOpen(true)}
            onOpenPaywall={() => setIsPaywallExplicitlyOpen(true)}
            trialDaysLeft={trialState.daysRemaining}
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
            onUpdatePartner={actions.updatePartners}
            calculatedData={calculatedData}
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
          />
        )}
      </main>

      {/* Mobile Floating 56px Frosted Navigation Pill Bar */}
      <NavTabs activeTab={activeTab} onTabChange={setActiveTab} />

      {/* Modals & Tools */}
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

      {isPaywallVisible && (
        <PaywallModal
          isOpen={true}
          onClose={handleClosePaywall}
          trialState={trialState}
          allowDismiss={!trialState.isExpired}
        />
      )}
    </div>
  );
}
