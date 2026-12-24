import { create } from "zustand";

interface DebugUiState {
  open: boolean;
  showColliders: boolean;
  showPaths: boolean;
  toggleOpen: () => void;
  setOpen: (open: boolean) => void;
  setShowColliders: (show: boolean) => void;
  setShowPaths: (show: boolean) => void;
}

export const useDebugUi = create<DebugUiState>((set) => ({
  open: false,
  showColliders: false,
  showPaths: false,
  toggleOpen: () => set((state) => ({ open: !state.open })),
  setOpen: (open) => set({ open }),
  setShowColliders: (showColliders) => set({ showColliders }),
  setShowPaths: (showPaths) => set({ showPaths }),
}));
