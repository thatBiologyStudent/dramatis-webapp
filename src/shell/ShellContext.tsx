import { createContext, useContext, type ReactNode } from 'react';
import type { AppView, CharacterDraft, CreatorPreset } from '../types';

/** Everything the shell pieces (sidebar, welcome, phone tabs) need from App. */
export interface ShellState {
  characters: CharacterDraft[];
  presets: CreatorPreset[];
  activeCharacterId: string;
  view: AppView;
  setView: (view: AppView) => void;
  /** Open a character in the Studio. */
  openCharacter: (id: string) => void;
  openNewCharacterModal: (presetId?: string) => void;
  duplicateCharacter: (id: string) => void;
  deleteCharacter: (id: string) => void;
  importV2Card: (rawJson: string, avatarUrl?: string) => { ok: boolean; error?: string };
  openSettings: () => void;
  /** Addon build: save a draft as a Mezzanine card (no-op entry on the web build). */
  saveToMezzanine?: (character: CharacterDraft) => Promise<void>;
}

const ShellContext = createContext<ShellState | null>(null);

export function ShellProvider({ value, children }: { value: ShellState; children: ReactNode }) {
  return <ShellContext.Provider value={value}>{children}</ShellContext.Provider>;
}

export function useShell(): ShellState {
  const ctx = useContext(ShellContext);
  if (!ctx) throw new Error('useShell must be used inside ShellProvider');
  return ctx;
}
