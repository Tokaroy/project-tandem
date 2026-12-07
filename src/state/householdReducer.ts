import {
  updateActiveScenarioInState,
  addScenarioToState,
  deleteScenarioFromState,
  selectScenarioInState,
  type ScenarioSnapshotInput
} from '../domain/scenarios.ts';
import type {
  AppState,
  ClosedMonthRecord,
  Expense,
  Partner,
  ScenarioConfig
} from '../domain/types.ts';
import { migrateAndNormalizeAppState } from './schema.ts';

const MONTH_KEY_REGEX = /^\d{4}-(0[1-9]|1[0-2])$/;

export const HOUSEHOLD_ACTIONS = Object.freeze({
  UPDATE_PARTNERS: 'UPDATE_PARTNERS',
  UPDATE_EXPENSES: 'UPDATE_EXPENSES',
  SET_SAVINGS_TARGET: 'SET_SAVINGS_TARGET',
  TOGGLE_SCENARIO_MODE: 'TOGGLE_SCENARIO_MODE',
  UPDATE_ACTIVE_SCENARIO: 'UPDATE_ACTIVE_SCENARIO',
  ADD_SCENARIO: 'ADD_SCENARIO',
  DELETE_SCENARIO: 'DELETE_SCENARIO',
  SELECT_SCENARIO: 'SELECT_SCENARIO',
  CLOSE_MONTH: 'CLOSE_MONTH',
  COMPLETE_ONBOARDING: 'COMPLETE_ONBOARDING',
  IMPORT_STATE: 'IMPORT_STATE'
} as const);

export interface CompleteOnboardingPayload {
  partners?: Partner[];
  savingsTargetMonthly?: number;
}

export type HouseholdAction =
  | { type: typeof HOUSEHOLD_ACTIONS.UPDATE_PARTNERS; payload: Partner[] }
  | { type: typeof HOUSEHOLD_ACTIONS.UPDATE_EXPENSES; payload: Expense[] }
  | { type: typeof HOUSEHOLD_ACTIONS.SET_SAVINGS_TARGET; payload: number }
  | { type: typeof HOUSEHOLD_ACTIONS.TOGGLE_SCENARIO_MODE }
  | {
      type: typeof HOUSEHOLD_ACTIONS.UPDATE_ACTIVE_SCENARIO;
      payload: Partial<ScenarioConfig> | null;
    }
  | {
      type: typeof HOUSEHOLD_ACTIONS.ADD_SCENARIO;
      payload?: { name?: string; snapshot?: ScenarioSnapshotInput | null };
    }
  | { type: typeof HOUSEHOLD_ACTIONS.DELETE_SCENARIO; payload: string }
  | { type: typeof HOUSEHOLD_ACTIONS.SELECT_SCENARIO; payload: string }
  | { type: typeof HOUSEHOLD_ACTIONS.CLOSE_MONTH; payload: ClosedMonthRecord }
  | {
      type: typeof HOUSEHOLD_ACTIONS.COMPLETE_ONBOARDING;
      payload?: CompleteOnboardingPayload;
    }
  | { type: typeof HOUSEHOLD_ACTIONS.IMPORT_STATE; payload: unknown };

/**
 * Pure reducer governing all household state transitions.
 */
export function householdReducer(
  state: AppState,
  action: HouseholdAction | null | undefined
): AppState {
  switch (action?.type) {
    case HOUSEHOLD_ACTIONS.UPDATE_PARTNERS:
      return {
        ...state,
        partners: Array.isArray(action.payload) ? action.payload : state.partners
      };

    case HOUSEHOLD_ACTIONS.UPDATE_EXPENSES:
      return {
        ...state,
        expenses: Array.isArray(action.payload) ? action.payload : state.expenses
      };

    case HOUSEHOLD_ACTIONS.SET_SAVINGS_TARGET: {
      const nextTarget = Number(action.payload);
      return {
        ...state,
        savingsTargetMonthly: Number.isFinite(nextTarget) ? Math.max(0, nextTarget) : 0
      };
    }

    case HOUSEHOLD_ACTIONS.TOGGLE_SCENARIO_MODE:
      return {
        ...state,
        scenarioMode: !state.scenarioMode
      };

    case HOUSEHOLD_ACTIONS.UPDATE_ACTIVE_SCENARIO:
      return updateActiveScenarioInState(state, action.payload);

    case HOUSEHOLD_ACTIONS.ADD_SCENARIO:
      return addScenarioToState(state, action.payload?.name, action.payload?.snapshot);

    case HOUSEHOLD_ACTIONS.DELETE_SCENARIO:
      return deleteScenarioFromState(state, action.payload);

    case HOUSEHOLD_ACTIONS.SELECT_SCENARIO:
      return selectScenarioInState(state, action.payload);

    case HOUSEHOLD_ACTIONS.CLOSE_MONTH: {
      const rec = action.payload;
      if (!rec || typeof rec !== 'object' || typeof rec.monthKey !== 'string') {
        return state;
      }
      const monthKey = rec.monthKey.trim();
      if (!MONTH_KEY_REGEX.test(monthKey)) {
        return state;
      }

      const rawNet = Number(rec.netCashflowMonthly);
      const rawTarget = Number(rec.savingsTargetMonthly);
      const rawSaved = Number(rec.savedAmount);
      const sanitizedRecord: ClosedMonthRecord = {
        monthKey,
        closedAt:
          typeof rec.closedAt === 'string' && rec.closedAt.trim()
            ? rec.closedAt
            : new Date().toISOString(),
        netCashflowMonthly: Number.isFinite(rawNet) ? rawNet : 0,
        savingsTargetMonthly: Number.isFinite(rawTarget) ? Math.max(0, rawTarget) : 0,
        savedAmount: Number.isFinite(rawSaved) ? Math.max(0, rawSaved) : 0,
        hitTarget: Boolean(rec.hitTarget)
      };

      const existing = Array.isArray(state.closedMonths) ? state.closedMonths : [];
      const updated = [
        ...existing.filter((entry) => entry && entry.monthKey !== monthKey),
        sanitizedRecord
      ].sort((a, b) => a.monthKey.localeCompare(b.monthKey));

      return {
        ...state,
        closedMonths: updated
      };
    }

    case HOUSEHOLD_ACTIONS.COMPLETE_ONBOARDING: {
      const payload = action.payload;
      const nextPartners =
        payload && Array.isArray(payload.partners) ? payload.partners : state.partners;
      const rawTarget = payload?.savingsTargetMonthly;
      const nextTarget =
        rawTarget !== undefined && Number.isFinite(Number(rawTarget))
          ? Math.max(0, Number(rawTarget))
          : state.savingsTargetMonthly;
      return {
        ...state,
        partners: nextPartners,
        savingsTargetMonthly: nextTarget,
        onboardingCompleted: true
      };
    }

    case HOUSEHOLD_ACTIONS.IMPORT_STATE:
      return migrateAndNormalizeAppState(action.payload);

    default:
      return state;
  }
}
