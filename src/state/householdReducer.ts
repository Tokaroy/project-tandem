import {
  updateActiveScenarioInState,
  addScenarioToState,
  deleteScenarioFromState,
  selectScenarioInState,
  type ScenarioSnapshotInput
} from '../domain/scenarios.ts';
import type { AppState, Expense, Partner, ScenarioConfig } from '../domain/types.ts';
import { migrateAndNormalizeAppState } from './schema.ts';

export const HOUSEHOLD_ACTIONS = Object.freeze({
  UPDATE_PARTNERS: 'UPDATE_PARTNERS',
  UPDATE_EXPENSES: 'UPDATE_EXPENSES',
  SET_SAVINGS_TARGET: 'SET_SAVINGS_TARGET',
  TOGGLE_SCENARIO_MODE: 'TOGGLE_SCENARIO_MODE',
  UPDATE_ACTIVE_SCENARIO: 'UPDATE_ACTIVE_SCENARIO',
  ADD_SCENARIO: 'ADD_SCENARIO',
  DELETE_SCENARIO: 'DELETE_SCENARIO',
  SELECT_SCENARIO: 'SELECT_SCENARIO',
  IMPORT_STATE: 'IMPORT_STATE'
} as const);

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

    case HOUSEHOLD_ACTIONS.IMPORT_STATE:
      return migrateAndNormalizeAppState(action.payload);

    default:
      return state;
  }
}
