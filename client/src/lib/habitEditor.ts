import { useSyncExternalStore } from "react";

// Small shared state for habit actions that any row can trigger:
// which habit the edit sheet shows, which one is waiting for a delete
// confirmation, and which row is swiped open (only one at a time).
type State = { editId: string | null; deleteId: string | null; openRowId: string | null };
let state: State = { editId: null, deleteId: null, openRowId: null };
const listeners = new Set<() => void>();

function set(patch: Partial<State>) {
  state = { ...state, ...patch };
  listeners.forEach((l) => l());
}

function useSlice<T>(pick: (s: State) => T): T {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => pick(state),
  );
}

export const openHabitEditor = (id: string | null) => set({ editId: id, openRowId: null });
export const requestDeleteHabit = (id: string | null) => set({ deleteId: id, openRowId: null });
export const setOpenRow = (id: string | null) => set({ openRowId: id });

export const useHabitEditorTarget = () => useSlice((s) => s.editId);
export const useDeleteTarget = () => useSlice((s) => s.deleteId);
export const useOpenRow = () => useSlice((s) => s.openRowId);
