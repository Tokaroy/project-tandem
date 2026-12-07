import { useState, useEffect, useRef, type ChangeEvent, type FormEvent } from 'react';
import { formatMoney } from '../../utils/formatters.ts';
import { buildPropertyScenarioExpenses } from '../../domain/propertyPlanner.ts';
import type { ScenarioSnapshotInput } from '../../domain/scenarios.ts';
import type {
  CalculatedScenarioEntry,
  Expense,
  HouseholdSnapshot,
  Partner,
  ScenarioConfig,
  ScenarioDeltas
} from '../../domain/types.ts';
import {
  MortgageStressTester,
  type ApplyMortgageStressPayload
} from './MortgageStressTester.tsx';
import {
  PropertyPlanner,
  type ApplyPropertyPlanPayload
} from './PropertyPlanner.tsx';

export interface ScenarioEngineData {
  baseline: HouseholdSnapshot;
  scenario: HouseholdSnapshot | null;
  deltas: ScenarioDeltas | null;
  multiScenarios: CalculatedScenarioEntry[];
  activeScenarioId: string | null;
}

export type ScenarioToolTab = 'life' | 'mortgage' | 'property';

export interface ScenarioEngineProps {
  scenarioMode: boolean;
  onToggleScenario: () => void;
  scenarioData: ScenarioEngineData;
  onUpdateScenario: (updatedScenario: Partial<ScenarioConfig>) => void;
  onAddScenario: (name: string, snapshot?: ScenarioSnapshotInput | null) => void;
  onDeleteScenario: (id: string) => void;
  onSelectScenario: (id: string) => void;
  partners: Partner[];
  baselineExpenses: Expense[];
  activeToolTab?: ScenarioToolTab;
  onToolTabChange?: (tool: ScenarioToolTab) => void;
}

export function ScenarioEngine({
  scenarioMode,
  onToggleScenario,
  scenarioData,
  onUpdateScenario,
  onAddScenario,
  onDeleteScenario,
  onSelectScenario,
  partners,
  baselineExpenses,
  activeToolTab,
  onToolTabChange
}: ScenarioEngineProps) {
  const [internalTool, setInternalTool] = useState<ScenarioToolTab>('life');
  const activeTool = activeToolTab ?? internalTool;
  const setActiveTool = (next: ScenarioToolTab) => {
    setInternalTool(next);
    onToolTabChange?.(next);
  };
  const [targetPartner, setTargetPartner] = useState<'p1' | 'p2'>('p2');
  const [isNamingSave, setIsNamingSave] = useState(false);
  const [saveNameInput, setSaveNameInput] = useState('');
  const [justSaved, setJustSaved] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (saveTimerRef.current) {
        clearTimeout(saveTimerRef.current);
      }
    };
  }, []);

  const p1Name = partners?.[0]?.name || 'Alex';
  const p2Name = partners?.[1]?.name || 'Sam';
  const activePartnerName = targetPartner === 'p1' ? p1Name : p2Name;
  const otherPartnerName = targetPartner === 'p1' ? p2Name : p1Name;

  const multiScenarios = scenarioData?.multiScenarios || [];
  const activeScenarioId = scenarioData?.activeScenarioId;
  const activeCalc =
    multiScenarios.find((s) => s.id === activeScenarioId) || multiScenarios[0] || null;
  const activeRaw = activeCalc?.rawConfig || null;

  const currentOverrides = activeRaw?.incomeOverrides || {
    p1: { salary: null, salaryPercent: 100 },
    p2: { salary: null, salaryPercent: 100 }
  };

  const partnerCut = 100 - (currentOverrides[targetPartner]?.salaryPercent ?? 100);

  const handleCutChange = (e: ChangeEvent<HTMLInputElement>) => {
    const rawCut = Number(e.target.value);
    const cut = Number.isFinite(rawCut) ? Math.min(100, Math.max(0, rawCut)) : 0;
    const newPercent = 100 - cut;
    if (!scenarioMode) onToggleScenario();

    onUpdateScenario({
      ...activeRaw,
      name: `${activePartnerName} −${cut}% Income`,
      incomeOverrides: {
        ...currentOverrides,
        [targetPartner]: { salaryPercent: newPercent, salary: null }
      }
    });
  };

  const applyPreset = (type: 'parental_leave' | 'single_income' | 'mortgage_rise') => {
    if (!scenarioMode) onToggleScenario();

    if (type === 'parental_leave') {
      onUpdateScenario({
        ...activeRaw,
        name: `${activePartnerName} Parental Leave`,
        presetKey: 'parental_leave',
        incomeOverrides: {
          p1:
            targetPartner === 'p1'
              ? { salaryPercent: 50, salary: null }
              : { salary: null, salaryPercent: 100 },
          p2:
            targetPartner === 'p2'
              ? { salaryPercent: 50, salary: null }
              : { salary: null, salaryPercent: 100 }
        }
      });
    } else if (type === 'single_income') {
      onUpdateScenario({
        ...activeRaw,
        name: `Single Income (${otherPartnerName} only)`,
        presetKey: 'single_income',
        incomeOverrides: {
          p1:
            targetPartner === 'p1'
              ? { salaryPercent: 0, salary: null }
              : { salary: null, salaryPercent: 100 },
          p2:
            targetPartner === 'p2'
              ? { salaryPercent: 0, salary: null }
              : { salary: null, salaryPercent: 100 }
        }
      });
    } else if (type === 'mortgage_rise') {
      const newMortgage: Expense = {
        id: `scen_mortgage_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        label: 'Mortgage Surge',
        amount: 4200,
        frequency: 'monthly',
        assignedTo: 'shared',
        category: 'Housing'
      };
      onUpdateScenario({
        ...activeRaw,
        name: 'Mortgage +$4,200',
        presetKey: 'mortgage_rise',
        expensesOverride: [
          ...(baselineExpenses || []).filter((e) => e.category !== 'Housing'),
          newMortgage
        ]
      });
    }
  };

  const resetScenario = () => {
    setIsNamingSave(false);
    onUpdateScenario({
      ...activeRaw,
      name: 'Baseline Position',
      presetKey: 'custom',
      incomeOverrides: {
        p1: { salary: null, salaryPercent: 100 },
        p2: { salary: null, salaryPercent: 100 }
      },
      expensesOverride: null
    });
  };

  const scenResult = activeCalc?.result || scenarioData?.baseline;
  const deltas = activeCalc?.deltas || { netCashflowMonthly: 0 };
  const scenarioBuffer = scenResult?.netCashflowMonthly ?? 0;
  const scenarioUsable = scenResult?.combinedUsableMonthly ?? 0;
  const scenarioExpenses = scenResult?.totalExpensesMonthly ?? 0;
  const savingsTarget =
    scenResult?.savingsTargetMonthly ?? activeRaw?.savingsTargetMonthly ?? 1500;

  const openSaveForm = () => {
    const defaultName = activeRaw?.name || `${activePartnerName} −${partnerCut}% Income`;
    setSaveNameInput(defaultName);
    setIsNamingSave(true);
  };

  const handleConfirmSave = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const trimmed = saveNameInput.trim();
    if (!trimmed) return;
    onAddScenario?.(trimmed, {
      presetKey: activeRaw?.presetKey || 'custom',
      incomeOverrides: currentOverrides,
      expensesOverride: activeRaw?.expensesOverride || null,
      savingsTargetMonthly: activeRaw?.savingsTargetMonthly
    });
    setIsNamingSave(false);
    setJustSaved(true);
    if (saveTimerRef.current) {
      clearTimeout(saveTimerRef.current);
    }
    saveTimerRef.current = setTimeout(() => {
      setJustSaved(false);
      saveTimerRef.current = null;
    }, 2000);
  };

  const handleApplyMortgageStress = (payload: ApplyMortgageStressPayload) => {
    const monthlyShock = Math.max(0, Math.round(payload.monthlyIncrease));
    onAddScenario(payload.name, {
      presetKey: 'mortgage_rate_hike',
      incomeOverrides: {
        p1: { salary: null, salaryPercent: 100 },
        p2: { salary: null, salaryPercent: 100 }
      },
      expensesOverride: [
        ...(baselineExpenses || []),
        {
          id: `mortgage_hike_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          label: `Mortgage Rate Hike (+${payload.rateHikePercent.toFixed(2)}%)`,
          amount: monthlyShock,
          frequency: 'monthly',
          assignedTo: 'shared',
          category: 'Housing'
        }
      ],
      savingsTargetMonthly: savingsTarget
    });
    setActiveTool('life');
  };

  const handleApplyPropertyPlan = (payload: ApplyPropertyPlanPayload) => {
    onAddScenario(payload.name, {
      presetKey: 'property_purchase',
      incomeOverrides: {
        p1: { salary: null, salaryPercent: 100 },
        p2: { salary: null, salaryPercent: 100 }
      },
      expensesOverride: buildPropertyScenarioExpenses(
        baselineExpenses,
        payload.monthlyRepayment,
        payload.buyerType,
        payload.expenseLabel
      ),
      savingsTargetMonthly: savingsTarget
    });
    setActiveTool('life');
  };

  return (
    <section className="section-panel" aria-label="What-If Scenario Stress Test">
      <div className="expenses-title-row">
        <h2 className="expenses-main-title">
          {activeTool === 'mortgage'
            ? 'Mortgage Rate Hike Shock'
            : activeTool === 'property'
              ? 'Property Stamp Duty Planner'
              : `What if ${activePartnerName} earned less?`}
        </h2>
        <div className="expenses-sub-row">
          <span className="expenses-count-tag">
            Nothing here affects your real data. Pick a playground below.
          </span>
        </div>
      </div>

      {/* Focused 3-Tool Playground Switcher */}
      <div className="cockpit-tool-switcher" role="tablist" aria-label="What-If scenario tools">
        <button
          type="button"
          role="tab"
          aria-selected={activeTool === 'life'}
          className={`cockpit-switch-btn${activeTool === 'life' ? ' active' : ''}`}
          onClick={() => setActiveTool('life')}
        >
          Life &amp; Income
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTool === 'mortgage'}
          className={`cockpit-switch-btn${activeTool === 'mortgage' ? ' active' : ''}`}
          onClick={() => setActiveTool('mortgage')}
        >
          Rate Hike
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTool === 'property'}
          className={`cockpit-switch-btn${activeTool === 'property' ? ' active' : ''}`}
          onClick={() => setActiveTool('property')}
        >
          Property Planner
        </button>
      </div>

      {/* Saved Scenarios Switcher Strip */}
      {multiScenarios.length > 0 && (
        <div className="saved-scenarios-strip" aria-label="Saved Scenarios">
          {multiScenarios.map((scen) => {
            const isActive = scen.id === activeCalc?.id;
            return (
              <div key={scen.id} className={`saved-scenario-pill ${isActive ? 'active' : ''}`}>
                <button
                  type="button"
                  className="saved-scenario-select"
                  aria-pressed={isActive}
                  onClick={() => {
                    onSelectScenario?.(scen.id);
                    setActiveTool('life');
                  }}
                >
                  {scen.name}
                </button>
                {multiScenarios.length > 1 && (
                  <button
                    type="button"
                    className="saved-scenario-delete"
                    aria-label={`Delete ${scen.name}`}
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteScenario?.(scen.id);
                    }}
                  >
                    ×
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      {activeTool === 'life' && (
        <>
          {/* Partner Selector Toggle */}
      <div className="scenario-partner-toggle" role="group" aria-label="Partner to stress-test">
        <button
          type="button"
          className={`scenario-partner-btn ${targetPartner === 'p1' ? 'active' : ''}`}
          aria-pressed={targetPartner === 'p1'}
          onClick={() => setTargetPartner('p1')}
        >
          {p1Name}
        </button>
        <button
          type="button"
          className={`scenario-partner-btn ${targetPartner === 'p2' ? 'active' : ''}`}
          aria-pressed={targetPartner === 'p2'}
          onClick={() => setTargetPartner('p2')}
        >
          {p2Name}
        </button>
      </div>

      {/* Preset Scenario Pills */}
      <div className="category-filter-row">
        <button
          type="button"
          className="cat-filter-btn"
          onClick={() => applyPreset('parental_leave')}
        >
          Parental leave
        </button>
        <button
          type="button"
          className="cat-filter-btn"
          onClick={() => applyPreset('single_income')}
        >
          Single income
        </button>
        <button
          type="button"
          className="cat-filter-btn"
          onClick={() => applyPreset('mortgage_rise')}
        >
          Mortgage +$4,200
        </button>
      </div>

      {/* Main What-If Leftover Display */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem', marginTop: '0.5rem' }}>
        <div
          style={{
            fontFamily: 'var(--font-mono)',
            fontSize: '0.72rem',
            color: 'var(--text-muted)',
            textTransform: 'uppercase',
            letterSpacing: '0.12em'
          }}
        >
          Left over each month
        </div>
        <div
          style={{
            fontFamily: 'var(--font-body)',
            fontVariantNumeric: 'tabular-nums',
            fontSize: '3.25rem',
            fontWeight: 700,
            color: scenarioBuffer < 0 ? 'var(--deficit)' : 'var(--primary)',
            lineHeight: 1,
            letterSpacing: '-0.035em'
          }}
        >
          {formatMoney(scenarioBuffer)}
        </div>
        <div style={{ fontSize: '0.875rem', color: 'var(--text-secondary)' }}>
          {deltas.netCashflowMonthly < 0
            ? `−${formatMoney(Math.abs(deltas.netCashflowMonthly))}`
            : `+${formatMoney(deltas.netCashflowMonthly)}`}{' '}
          vs your normal month
        </div>
      </div>

      {/* Interactive Income Slider */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem', marginTop: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontSize: '0.9rem', color: 'var(--text-main)', fontWeight: 500 }}>
            {activePartnerName}&apos;s income
          </span>
          <span
            style={{
              fontFamily: 'var(--font-body)',
              fontVariantNumeric: 'tabular-nums',
              fontSize: '0.95rem',
              fontWeight: 600,
              color: 'var(--amber-light)'
            }}
          >
            −{partnerCut}%
          </span>
        </div>

        <input
          type="range"
          min="0"
          max="100"
          step="5"
          value={partnerCut}
          onChange={handleCutChange}
          aria-label={`${activePartnerName}'s income reduction percentage`}
          className="scenario-range-slider"
        />

        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            fontFamily: 'var(--font-mono)',
            fontSize: '0.75rem',
            color: 'var(--text-muted)'
          }}
        >
          <span>no change</span>
          <span>no income</span>
        </div>
      </div>

      {/* Scenario Flow Breakdown */}
      <div className="cashflow-flow-list" style={{ marginTop: '0.5rem' }}>
        <div className="flow-row">
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Coming in</span>
          <span
            style={{
              fontFamily: 'var(--font-body)',
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 600,
              color: 'var(--text-main)',
              fontSize: '0.95rem'
            }}
          >
            {formatMoney(scenarioUsable)}
          </span>
        </div>
        <div className="flow-row">
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Going out</span>
          <span
            style={{
              fontFamily: 'var(--font-body)',
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 600,
              color: 'var(--text-main)',
              fontSize: '0.95rem'
            }}
          >
            {formatMoney(scenarioExpenses)}
          </span>
        </div>
        <div className="flow-row">
          <span style={{ color: 'var(--text-secondary)', fontSize: '0.875rem' }}>Savings buffer</span>
          <span
            style={{
              fontFamily: 'var(--font-body)',
              fontVariantNumeric: 'tabular-nums',
              fontWeight: 600,
              color: scenarioBuffer >= savingsTarget ? 'var(--primary)' : 'var(--amber-light)',
              fontSize: '0.95rem'
            }}
          >
            {scenarioBuffer >= savingsTarget
              ? `Target met (${formatMoney(savingsTarget)})`
              : `Shortfall (${formatMoney(scenarioBuffer)})`}
          </span>
        </div>
      </div>

      {/* Action Buttons */}
      <div className="scenario-actions-row">
        <button
          type="button"
          className="btn btn-secondary scenario-reset-btn"
          onClick={resetScenario}
        >
          Reset
        </button>
        <button
          type="button"
          className="btn btn-primary scenario-save-btn"
          onClick={openSaveForm}
        >
          {justSaved ? 'Saved ✓' : 'Save scenario'}
        </button>
      </div>

          {isNamingSave && (
            <form onSubmit={handleConfirmSave} className="scenario-save-form">
              <input
                type="text"
                className="input-field scenario-save-input"
                aria-label="Scenario name"
                value={saveNameInput}
                onChange={(e) => setSaveNameInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setIsNamingSave(false);
                  }
                }}
                placeholder="Name this scenario..."
                autoFocus
              />
              <div className="scenario-save-actions">
                <button
                  type="submit"
                  className="btn btn-primary btn-sm"
                  disabled={!saveNameInput.trim()}
                >
                  Confirm
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setIsNamingSave(false)}
                >
                  Cancel
                </button>
              </div>
            </form>
          )}
        </>
      )}

      {activeTool === 'mortgage' && (
        <MortgageStressTester
          baselineNetCashflowMonthly={scenarioData?.baseline?.netCashflowMonthly ?? 0}
          savingsTargetMonthly={savingsTarget}
          onApplyScenario={handleApplyMortgageStress}
        />
      )}

      {activeTool === 'property' && (
        <PropertyPlanner
          baselineNetCashflowMonthly={scenarioData?.baseline?.netCashflowMonthly ?? 0}
          savingsTargetMonthly={savingsTarget}
          baselineExpenses={baselineExpenses}
          onApplyScenario={handleApplyPropertyPlan}
        />
      )}
    </section>
  );
}
