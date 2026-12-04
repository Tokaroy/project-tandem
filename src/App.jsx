import React, { useState, useMemo, useCallback } from 'react';
import { calculateHousehold } from './logic/calculator';
import { resolveActiveScenario } from './domain/scenarios';
import { useHouseholdStore } from './state/useHouseholdStore';
import { useTrialState } from './storage/useTrialState';

import { DesktopSidebar } from './components/DesktopSidebar';
import { NavTabs } from './components/NavTabs';
import { HeroDashboard } from './components/HeroDashboard';
import { IncomeSection } from './components/IncomeSection';
import { ExpenseSection } from './components/ExpenseSection';
import { ScenarioEngine } from './components/ScenarioEngine';
import { AssumptionsModal } from './components/AssumptionsModal';
import { ExportModal } from './components/ExportModal';
import FeedbackModal from './components/FeedbackModal';
import { PaywallModal } from './components/PaywallModal';

export default function App() {
  const { state: appState, actions } = useHouseholdStore();
  const [activeTab, setActiveTab] = useState('overview'); // 'overview' | 'income' | 'expenses' | 'scenario'
  const [isAssumptionsModalOpen, setIsAssumptionsModalOpen] = useState(false);
  const [isExportModalOpen, setIsExportModalOpen] = useState(false);
  const [isFeedbackModalOpen, setIsFeedbackModalOpen] = useState(false);

  // 14-Day Free Trial State
  const trialState = useTrialState();
  const [isPaywallExplicitlyOpen, setIsPaywallExplicitlyOpen] = useState(false);
  const [dismissedExpiredSession, setDismissedExpiredSession] = useState(false);

  const isPaywallVisible = isPaywallExplicitlyOpen || (trialState.isExpired && !dismissedExpiredSession);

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
    (name = 'Custom Scenario', snapshot = null) => {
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
    appState.scenarioMode &&
    activeScenarioRaw?.savingsTargetMonthly !== undefined &&
    activeScenarioRaw?.savingsTargetMonthly !== null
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
              ...activeScenarioRaw,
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
