import React, { useState, useMemo, useCallback } from 'react';
import { useLocalStorage } from './storage/useLocalStorage';
import { DEFAULT_APP_STATE } from './storage/defaults';
import { calculateHousehold } from './logic/calculator';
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
  const [appState, setAppState] = useLocalStorage('project_tandem_app_v1', DEFAULT_APP_STATE, 'household_clarity_app_v1');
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

  // Handler functions
  const handleUpdatePartner = (updatedPartners) => {
    setAppState((prev) => ({
      ...prev,
      partners: updatedPartners
    }));
  };

  const handleUpdateExpenses = (updatedExpenses) => {
    setAppState((prev) => ({
      ...prev,
      expenses: updatedExpenses
    }));
  };

  const handleSavingsChange = (newTarget) => {
    setAppState((prev) => ({
      ...prev,
      savingsTargetMonthly: newTarget
    }));
  };

  const handleToggleScenario = () => {
    const willEnable = !appState.scenarioMode;
    setAppState((prev) => ({
      ...prev,
      scenarioMode: !prev.scenarioMode
    }));
    if (willEnable) {
      setActiveTab('scenario');
    }
  };

  const handleUpdateScenario = (updatedScenario) => {
    setAppState((prev) => {
      const scenarios = prev.scenarios && prev.scenarios.length > 0 ? prev.scenarios : [DEFAULT_APP_STATE.scenarios[0]];
      const activeId = scenarios.some((s) => s.id === prev.activeScenarioId)
        ? prev.activeScenarioId
        : scenarios[0]?.id;
      const updatedList = scenarios.map((s) => (s.id === activeId ? { ...s, ...updatedScenario } : s));
      const nextActiveScenario = updatedList.find((s) => s.id === activeId) || updatedScenario;
      return {
        ...prev,
        scenarios: updatedList,
        activeScenarioId: activeId,
        scenario: nextActiveScenario
      };
    });
  };

  const handleClosePaywall = useCallback(() => {
    setIsPaywallExplicitlyOpen(false);
    if (trialState.isExpired) {
      setDismissedExpiredSession(true);
    }
  }, [trialState.isExpired]);

  const handleAddScenario = (name = "Custom Scenario", snapshot = null) => {
    setAppState((prev) => {
      const newId = `scen-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const baseOverrides = snapshot?.incomeOverrides;
      const newScen = {
        id: newId,
        name: name.trim() || "Custom Scenario",
        presetKey: snapshot?.presetKey || 'custom',
        incomeOverrides: {
          p1: {
            salary: baseOverrides?.p1?.salary ?? null,
            salaryPercent: baseOverrides?.p1?.salaryPercent ?? 100
          },
          p2: {
            salary: baseOverrides?.p2?.salary ?? null,
            salaryPercent: baseOverrides?.p2?.salaryPercent ?? 100
          }
        },
        expensesOverride: Array.isArray(snapshot?.expensesOverride)
          ? snapshot.expensesOverride.map((exp) => ({ ...exp }))
          : null,
        savingsTargetMonthly: snapshot?.savingsTargetMonthly ?? prev.savingsTargetMonthly ?? 1500
      };
      const existing = prev.scenarios || [];
      return {
        ...prev,
        scenarios: [...existing, newScen],
        activeScenarioId: newId,
        scenario: newScen,
        scenarioMode: true
      };
    });
    setActiveTab('scenario');
  };

  const handleDeleteScenario = (id) => {
    setAppState((prev) => {
      const existing = prev.scenarios || [];
      const filtered = existing.filter((s) => s.id !== id);
      const remaining = filtered.length > 0 ? filtered : [DEFAULT_APP_STATE.scenarios[0]];
      const stillActive = remaining.find((s) => s.id === prev.activeScenarioId);
      const nextActive = stillActive || remaining[0];
      return {
        ...prev,
        scenarios: remaining,
        activeScenarioId: nextActive.id,
        scenario: nextActive
      };
    });
  };

  const handleSelectActiveScenario = (id) => {
    setAppState((prev) => {
      const existing = prev.scenarios || [];
      const found = existing.find((s) => s.id === id);
      if (!found) return prev;
      return {
        ...prev,
        activeScenarioId: id,
        scenario: found,
        scenarioMode: true
      };
    });
  };

  const activeScenarioRaw = useMemo(() => {
    const list = appState.scenarios || [];
    return list.find((s) => s.id === appState.activeScenarioId) || appState.scenario || list[0] || null;
  }, [appState.scenarios, appState.activeScenarioId, appState.scenario]);

  const dashboardExpenses = appState.scenarioMode && Array.isArray(activeScenarioRaw?.expensesOverride)
    ? activeScenarioRaw.expensesOverride
    : appState.expenses;
  const dashboardSavingsTarget = appState.scenarioMode && activeScenarioRaw?.savingsTargetMonthly !== undefined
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
            onSavingsChange={handleSavingsChange}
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
            onUpdateExpenses={handleUpdateExpenses}
            partners={appState.partners}
          />
        )}

        {/* Income Tab */}
        {activeTab === 'income' && (
          <IncomeSection
            partners={appState.partners}
            onUpdatePartner={handleUpdatePartner}
            calculatedData={calculatedData}
          />
        )}

        {/* What-If Scenario Tab */}
        {activeTab === 'scenario' && (
          <ScenarioEngine
            scenarioMode={appState.scenarioMode}
            onToggleScenario={handleToggleScenario}
            scenarioData={{
              ...appState.scenario,
              baseline: calculatedData.baseline,
              scenario: calculatedData.scenario,
              deltas: calculatedData.deltas,
              multiScenarios: calculatedData.multiScenarios,
              activeScenarioId: appState.activeScenarioId || calculatedData.activeScenarioId
            }}
            onUpdateScenario={handleUpdateScenario}
            onAddScenario={handleAddScenario}
            onDeleteScenario={handleDeleteScenario}
            onSelectScenario={handleSelectActiveScenario}
            partners={appState.partners}
            baselineExpenses={appState.expenses}
          />
        )}
      </main>

      {/* Mobile Floating 56px Frosted Navigation Pill Bar */}
      <NavTabs
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />

      {/* Modals & Tools */}
      <ExportModal
        isOpen={isExportModalOpen}
        onClose={() => setIsExportModalOpen(false)}
        appState={appState}
        calculatedData={calculatedData}
        onImportState={(newState) => setAppState({ ...DEFAULT_APP_STATE, ...newState })}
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
