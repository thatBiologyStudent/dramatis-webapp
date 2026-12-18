import { Check, Download, Eye, Loader2 } from 'lucide-react';
import type { CharacterDraft, CreatorPreset } from '../types';
import { AvatarFrame } from '../components/AvatarFrame';
import { HeaderSettingsButton, headerBtn } from '../shell/HeaderSettingsButton';

/** Addon build: the Mezzanine save/done controls shown in the header. */
export interface AddonHeaderControls {
  saveLabel: string;
  dirty: boolean;
  busy: boolean;
  onSave: () => void;
  onDone: () => void;
}

interface StudioHeaderProps {
  character: CharacterDraft;
  preset: CreatorPreset;
  completedCount: number;
  totalSteps: number;
  totalTokens: number;
  onUpdateCharacter: (updater: (prev: CharacterDraft) => CharacterDraft) => void;
  onPreview: () => void;
  /** Jump to the Review & Export step. */
  onExport: () => void;
  onOpenSettings: () => void;
  /** Addon build only: Mezzanine save/done controls. */
  addonControls?: AddonHeaderControls;
}

/** 57px studio header (Mezzanine centre-header style): editable portrait, name input, meta
 *  line; Preview card / Export / Settings on the right. */
export function StudioHeader({
  character,
  preset,
  completedCount,
  totalSteps,
  totalTokens,
  onUpdateCharacter,
  onPreview,
  onExport,
  onOpenSettings,
  addonControls,
}: StudioHeaderProps) {
  return (
    <header className="flex h-[57px] shrink-0 items-center gap-3 border-b border-[#212129] bg-[#0F0F13] px-5">
      <AvatarFrame
        src={character.avatarUrl}
        name={character.name}
        size="sm"
        editable
        cropAspects={['original', '2:3', '3:4', '1:1']}
        maxOutput={1024}
        onChangeAvatar={(dataUrl) =>
          onUpdateCharacter((prev) => ({
            ...prev,
            avatarUrl: dataUrl,
            updatedAt: new Date().toISOString(),
          }))
        }
      />
      <div className="min-w-0 flex-1">
        <input
          type="text"
          value={character.name}
          onChange={(e) =>
            onUpdateCharacter((prev) => ({
              ...prev,
              name: e.target.value,
              updatedAt: new Date().toISOString(),
            }))
          }
          placeholder="Character Name"
          aria-label="Character name"
          className="w-full max-w-md truncate bg-transparent font-display text-[17px] font-semibold text-[#ECEAE4] focus:outline-none"
        />
        <div className="truncate text-[11px] text-[#9C988D]">
          {preset.name} · {completedCount}/{totalSteps} steps · ~{totalTokens} tokens
          {addonControls && (
            <span className={addonControls.dirty ? 'text-[#D99B3E]' : 'text-[#6BC28B]'}>
              {' · '}
              {addonControls.dirty ? 'Unsaved changes' : 'Saved'}
            </span>
          )}
        </div>
      </div>
      <button type="button" onClick={onPreview} className={headerBtn} title="Preview card">
        <Eye className="h-3.5 w-3.5 text-[#D99B3E]" />
        <span className={addonControls ? 'hidden lg:inline' : undefined}>Preview card</span>
      </button>
      <button type="button" onClick={onExport} className={headerBtn} title="Export">
        <Download className="h-3.5 w-3.5 text-[#D99B3E]" />
        <span className={addonControls ? 'hidden lg:inline' : undefined}>Export</span>
      </button>
      {addonControls && (
        <>
          <button
            type="button"
            onClick={addonControls.onSave}
            disabled={addonControls.busy}
            title={addonControls.saveLabel}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#D99B3E] px-2.5 py-1.5 text-xs font-medium text-[#1A1208] transition-colors hover:bg-[#E5AB52] disabled:opacity-50"
          >
            {addonControls.busy ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Check className="h-3.5 w-3.5" />
            )}
            <span className="hidden sm:inline">{addonControls.saveLabel}</span>
            <span className="sm:hidden">
              {addonControls.saveLabel.startsWith('Update') ? 'Update' : 'Save'}
            </span>
          </button>
          <button
            type="button"
            onClick={addonControls.onDone}
            disabled={addonControls.busy}
            title="Done — close Dramatis and return to Mezzanine"
            className={headerBtn}
          >
            Done
          </button>
        </>
      )}
      <HeaderSettingsButton onOpen={onOpenSettings} />
    </header>
  );
}
