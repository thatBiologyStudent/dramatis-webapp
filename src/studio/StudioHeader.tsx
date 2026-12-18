import { Download, Eye } from 'lucide-react';
import type { CharacterDraft, CreatorPreset } from '../types';
import { AvatarFrame } from '../components/AvatarFrame';
import { HeaderSettingsButton, headerBtn } from '../shell/HeaderSettingsButton';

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
        </div>
      </div>
      <button type="button" onClick={onPreview} className={headerBtn}>
        <Eye className="h-3.5 w-3.5 text-[#D99B3E]" /> Preview card
      </button>
      <button type="button" onClick={onExport} className={headerBtn}>
        <Download className="h-3.5 w-3.5 text-[#D99B3E]" /> Export
      </button>
      <HeaderSettingsButton onOpen={onOpenSettings} />
    </header>
  );
}
