import { useCallback, useReducer } from "react";
import { DESIGN_DEFAULTS, type ArchitecturalElement, type Design, type PlacedFurniture, type RoomContext, type RoomPlan, type RoomWall } from "@/types/room";

const HISTORY_LIMIT = 50;

export interface RoomStoreState {
  plan: RoomPlan;
  past: RoomPlan[];
  future: RoomPlan[];
  selectedId: string | null;
  showClearances: boolean;
}

type Action =
  | { type: "SET_PLAN"; plan: RoomPlan }
  | { type: "PATCH"; patch: (plan: RoomPlan) => RoomPlan; history: boolean }
  | { type: "UNDO" }
  | { type: "REDO" }
  | { type: "SELECT"; id: string | null }
  | { type: "TOGGLE_CLEARANCES" };

function reducer(state: RoomStoreState, action: Action): RoomStoreState {
  switch (action.type) {
    case "SET_PLAN":
      return { ...state, plan: action.plan, past: [], future: [], selectedId: null };
    case "PATCH": {
      const plan = action.patch(state.plan);
      if (plan === state.plan) return state;
      const past = action.history ? [...state.past, state.plan].slice(-HISTORY_LIMIT) : state.past;
      return { ...state, plan, past, future: action.history ? [] : state.future };
    }
    case "UNDO": {
      const prev = state.past.at(-1);
      if (!prev) return state;
      return {
        ...state,
        plan: prev,
        past: state.past.slice(0, -1),
        future: [state.plan, ...state.future].slice(0, HISTORY_LIMIT),
        selectedId: null,
      };
    }
    case "REDO": {
      const next = state.future[0];
      if (!next) return state;
      return {
        ...state,
        plan: next,
        past: [...state.past, state.plan].slice(-HISTORY_LIMIT),
        future: state.future.slice(1),
        selectedId: null,
      };
    }
    case "SELECT":
      return { ...state, selectedId: action.id };
    case "TOGGLE_CLEARANCES":
      return { ...state, showClearances: !state.showClearances };
  }
}

let idCounter = 0;
export function nextInstanceId(): string {
  idCounter += 1;
  return `f${Date.now().toString(36)}${idCounter}`;
}

export function useRoomStore(initialPlan: RoomPlan) {
  const [state, dispatch] = useReducer(reducer, {
    plan: initialPlan,
    past: [],
    future: [],
    selectedId: null,
    showClearances: true,
  });

  const setPlan = useCallback((plan: RoomPlan) => dispatch({ type: "SET_PLAN", plan }), []);
  const select = useCallback((id: string | null) => dispatch({ type: "SELECT", id }), []);
  const toggleClearances = useCallback(() => dispatch({ type: "TOGGLE_CLEARANCES" }), []);
  const undo = useCallback(() => dispatch({ type: "UNDO" }), []);
  const redo = useCallback(() => dispatch({ type: "REDO" }), []);

  const addFurniture = useCallback((item: PlacedFurniture) => {
    dispatch({
      type: "PATCH",
      history: true,
      patch: (plan) => ({ ...plan, furniture: [...plan.furniture, item] }),
    });
  }, []);

  const updateFurniture = useCallback((id: string, patch: Partial<PlacedFurniture>, history = true) => {
    dispatch({
      type: "PATCH",
      history,
      patch: (plan) => ({
        ...plan,
        furniture: plan.furniture.map((f) => (f.instanceId === id ? { ...f, ...patch } : f)),
      }),
    });
  }, []);

  const rotateFurniture = useCallback((id: string, deltaDeg = 90) => {
    dispatch({
      type: "PATCH",
      history: true,
      patch: (plan) => ({
        ...plan,
        furniture: plan.furniture.map((f) =>
          f.instanceId === id ? { ...f, rotationDeg: ((f.rotationDeg + deltaDeg) % 360 + 360) % 360 } : f,
        ),
      }),
    });
  }, []);

  const removeFurniture = useCallback((id: string) => {
    dispatch({
      type: "PATCH",
      history: true,
      patch: (plan) => ({
        ...plan,
        furniture: plan.furniture.filter((f) => f.instanceId !== id),
      }),
    });
  }, []);

  const setContext = useCallback((patch: Partial<RoomContext>) => {
    dispatch({
      type: "PATCH",
      history: false,
      patch: (plan) => ({ ...plan, context: { ...plan.context, ...patch } }),
    });
  }, []);

  const setWalls = useCallback((walls: RoomWall[]) => {
    dispatch({
      type: "PATCH",
      history: true,
      patch: (plan) => ({ ...plan, walls }),
    });
  }, []);

  const addElement = useCallback((el: ArchitecturalElement) => {
    dispatch({
      type: "PATCH",
      history: true,
      patch: (plan) => ({ ...plan, architecturalElements: [...plan.architecturalElements, el] }),
    });
  }, []);

  const updateElement = useCallback((id: string, patch: Partial<ArchitecturalElement>) => {
    dispatch({
      type: "PATCH",
      history: true,
      patch: (plan) => ({
        ...plan,
        architecturalElements: plan.architecturalElements.map((e) => (e.id === id ? { ...e, ...patch } : e)),
      }),
    });
  }, []);

  const removeElement = useCallback((id: string) => {
    dispatch({
      type: "PATCH",
      history: true,
      patch: (plan) => ({
        ...plan,
        architecturalElements: plan.architecturalElements.filter((e) => e.id !== id),
      }),
    });
  }, []);

  const setDesign = useCallback((patch: Partial<Design>) => {
    dispatch({
      type: "PATCH",
      history: true,
      patch: (plan) => ({ ...plan, design: { ...(plan.design ?? DESIGN_DEFAULTS), ...patch } }),
    });
  }, []);

  const setUnitsDisplay = useCallback((unitsDisplay: RoomPlan["unitsDisplay"]) => {
    dispatch({
      type: "PATCH",
      history: false,
      patch: (plan) => ({ ...plan, unitsDisplay }),
    });
  }, []);

  return {
    state,
    actions: {
      setPlan,
      select,
      toggleClearances,
      undo,
      redo,
      addFurniture,
      updateFurniture,
      rotateFurniture,
      removeFurniture,
      setContext,
      setDesign,
      setUnitsDisplay,
      setWalls,
      addElement,
      updateElement,
      removeElement,
    },
  };
}

