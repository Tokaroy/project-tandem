import { useReducer, useEffect, useMemo, useRef } from 'react';
import {
  STORAGE_KEY,
  LEGACY_STORAGE_KEY,
  cloneDefaultAppState,
  migrateAndNormalizeAppState
} from './schema.js';
import { householdReducer, HOUSEHOLD_ACTIONS } from './householdReducer.js';

export function loadInitialHouseholdState() {
  if (typeof window === 'undefined' || !window.localStorage) {
    return cloneDefaultAppState();
  }

  try {
    const rawCurrent = window.localStorage.getItem(STORAGE_KEY);
    if (rawCurrent) {
      return migrateAndNormalizeAppState(JSON.parse(rawCurrent));
    }

    const rawLegacy = window.localStorage.getItem(LEGACY_STORAGE_KEY);
    if (rawLegacy) {
      return migrateAndNormalizeAppState(JSON.parse(rawLegacy));
    }
  } catch (error) {
    console.warn(`Error reading localStorage key "${STORAGE_KEY}":`, error);
  }

  return cloneDefaultAppState();
}

/**
 * Centralized household state hook backed by a pure reducer, schema migrations, and localStorage sync.
 */
export function useHouseholdStore() {
  const [state, dispatch] = useReducer(householdReducer, undefined, loadInitialHouseholdState);
  const lastPersistedJsonRef = useRef(null);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.localStorage) return;
    try {
      const serialized = JSON.stringify(state);
      if (serialized !== lastPersistedJsonRef.current) {
        window.localStorage.setItem(STORAGE_KEY, serialized);
        lastPersistedJsonRef.current = serialized;
      }
    } catch (error) {
      console.warn(`Error setting localStorage key "${STORAGE_KEY}":`, error);
    }
  }, [state]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;

    const handleStorageSync = (event) => {
      if (event.key !== STORAGE_KEY || !event.newValue) return;
      if (event.newValue === lastPersistedJsonRef.current) return;
      try {
        const parsed = JSON.parse(event.newValue);
        const normalized = migrateAndNormalizeAppState(parsed);
        const normalizedJson = JSON.stringify(normalized);
        if (normalizedJson === lastPersistedJsonRef.current) return;
        if (normalizedJson === event.newValue) {
          lastPersistedJsonRef.current = normalizedJson;
        }
        dispatch({ type: HOUSEHOLD_ACTIONS.IMPORT_STATE, payload: normalized });
      } catch {
        // Ignore malformed cross-tab updates
      }
    };

    window.addEventListener('storage', handleStorageSync);
    return () => window.removeEventListener('storage', handleStorageSync);
  }, []);

  const actions = useMemo(
    () => ({
      updatePartners: (partners) =>
        dispatch({ type: HOUSEHOLD_ACTIONS.UPDATE_PARTNERS, payload: partners }),
      updateExpenses: (expenses) =>
        dispatch({ type: HOUSEHOLD_ACTIONS.UPDATE_EXPENSES, payload: expenses }),
      setSavingsTarget: (target) =>
        dispatch({ type: HOUSEHOLD_ACTIONS.SET_SAVINGS_TARGET, payload: target }),
      toggleScenarioMode: () =>
        dispatch({ type: HOUSEHOLD_ACTIONS.TOGGLE_SCENARIO_MODE }),
      updateActiveScenario: (scenario) =>
        dispatch({ type: HOUSEHOLD_ACTIONS.UPDATE_ACTIVE_SCENARIO, payload: scenario }),
      addScenario: (name, snapshot = null) =>
        dispatch({ type: HOUSEHOLD_ACTIONS.ADD_SCENARIO, payload: { name, snapshot } }),
      deleteScenario: (id) =>
        dispatch({ type: HOUSEHOLD_ACTIONS.DELETE_SCENARIO, payload: id }),
      selectScenario: (id) =>
        dispatch({ type: HOUSEHOLD_ACTIONS.SELECT_SCENARIO, payload: id }),
      importState: (newState) =>
        dispatch({ type: HOUSEHOLD_ACTIONS.IMPORT_STATE, payload: newState })
    }),
    []
  );

  return { state, dispatch, actions };
}
