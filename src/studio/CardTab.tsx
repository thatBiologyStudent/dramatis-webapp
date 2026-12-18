import type { CharacterDraft, CreatorPreset } from '../types';
import { AvatarFrame } from '../components/AvatarFrame';
import { CreatorPageLink } from '../components/CreatorPageLink';

interface CardTabProps {
  character: CharacterDraft;
  preset: CreatorPreset;
  allPresets: CreatorPreset[];
  completedCount: number;
  totalSteps: number;
  totalTokens: number;
  onUpdateCharacter: (updater: (prev: CharacterDraft) => CharacterDraft) => void;
  onSwitchPreset: (presetId: string) => void;
}

/** Inspector "Card" tab: tagline, the active creator preset card & switcher, and a compact
 *  completeness summary. */
export function CardTab({
  character,
  preset,
  allPresets,
  completedCount,
  totalSteps,
  totalTokens,
  onUpdateCharacter,
  onSwitchPreset,
}: CardTabProps) {
  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="studio-tagline" className="mb-1 block text-[11px] font-medium text-[#9C988D]">
          Tagline
        </label>
        <input
          id="studio-tagline"
          type="text"
          value={character.tagline}
          onChange={(e) =>
            onUpdateCharacter((prev) => ({
              ...prev,
              tagline: e.target.value,
              updatedAt: new Date().toISOString(),
            }))
          }
          placeholder="Add a short one-line role or premise..."
          className="w-full rounded-lg border border-[#2A2A34] bg-[#0E0E12] px-2.5 py-1.5 text-sm text-[#ECEAE4] placeholder:text-[#706D64] focus:border-accent focus:outline-none"
        />
      </div>

      <div>
        <p className="mb-1.5 text-[11px] font-medium text-[#9C988D]">Creator preset</p>
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <AvatarFrame src={preset.authorAvatar} name={preset.author} size="sm" />
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-[#ECEAE4]">{preset.author}</p>
              <p className="truncate text-[11px] text-accent2">
                {preset.theme || 'General RP'} · {preset.formatStyle.toUpperCase()}
              </p>
            </div>
          </div>
          <CreatorPageLink
            url={preset.authorUrl}
            platform={preset.authorPlatform}
            authorName={preset.author}
            size="xs"
          />
        </div>
        <select
          value={preset.id}
          onChange={(e) => onSwitchPreset(e.target.value)}
          aria-label="Switch creator preset"
          className="mt-2 w-full cursor-pointer rounded-lg border border-[#2A2A34] bg-[#0E0E12] px-2 py-1.5 text-xs text-[#ECEAE4] focus:border-accent focus:outline-none"
        >
          {allPresets.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name} — {p.author} ({p.theme})
            </option>
          ))}
        </select>
      </div>

      <div>
        <p className="mb-1 text-[11px] font-medium text-[#9C988D]">Progress</p>
        {preset.cardKind === 'world' && (
          <p className="mb-1 text-xs text-[#CFCBC0]">
            World · {(character.npcs ?? []).filter((n) => n.name.trim()).length} people ·{' '}
            {(character.locations ?? []).filter((l) => l.name.trim()).length} places
          </p>
        )}
        <div className="flex items-center justify-between text-xs text-[#CFCBC0]">
          <span className="tabular-nums">
            {completedCount}/{totalSteps} steps
          </span>
          <span className="font-mono tabular-nums text-[#706D64]">~{totalTokens} tokens</span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
          <div
            className="h-full bg-accent transition-all duration-200"
            style={{ width: `${totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0}%` }}
          />
        </div>
      </div>
    </div>
  );
}
