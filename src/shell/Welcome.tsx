import { useMemo } from 'react';
import { Plus, Upload } from 'lucide-react';
import type { CharacterDraft, CreatorPreset } from '../types';
import { withBase } from '../utils/base';
import { Button } from '../ui';
import { useShell } from './ShellContext';
import { CharacterThumb, useCardImport } from './characterShared';
import { HeaderSettingsButton } from './HeaderSettingsButton';

const LOGO = '/logo.webp';

/** Centre column when no character is open: 57px header (Settings), brand, actions,
 *  recent characters (or the empty state). `showHeader={false}` on phones (their slim
 *  top bar already carries the title). */
export function Welcome({ showHeader = true }: { showHeader?: boolean }) {
  const { characters, presets, openCharacter, openNewCharacterModal, openSettings } = useShell();
  const { input: importInput, open: openImport, error: importError } = useCardImport();
  const presetMap = useMemo(() => new Map(presets.map((p) => [p.id, p])), [presets]);
  const recent = useMemo(
    () => [...characters].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, 6),
    [characters]
  );

  return (
    <div className="flex h-full min-h-0 flex-col">
      {showHeader && (
        <header className="flex h-[57px] shrink-0 items-center justify-between border-b border-[#212129] bg-[#0F0F13] px-5">
          <span className="font-display text-base font-semibold text-[#ECEAE4]">Dramatis</span>
          <HeaderSettingsButton onOpen={openSettings} />
        </header>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-3xl flex-col items-center justify-center px-6 py-10">
          <img src={withBase(LOGO)} alt="" className="h-22 w-22" />
          <h1 className="mt-3 font-display text-[34px] font-semibold">Dramatis</h1>
          <p className="mt-1 text-sm text-muted">Build roleplay characters step by step</p>
          <div className="mt-5 flex items-center gap-2">
            <Button variant="primary" icon={<Plus size={14} />} onClick={() => openNewCharacterModal()}>
              New card
            </Button>
            <Button variant="secondary" icon={<Upload size={14} />} onClick={openImport}>
              Import card
            </Button>
          </div>
          {importInput}
          {importError && (
            <p role="alert" className="mt-3 text-xs text-crimson">
              {importError}
            </p>
          )}

          {characters.length === 0 ? (
            <div className="mt-10 max-w-md text-center">
              <h2 className="mb-1 font-display text-lg font-semibold">No cards yet</h2>
              <p className="text-sm text-muted">
                Start a new card and Dramatis walks you through it step by step, or import a
                Character Card V2 (PNG or JSON).
              </p>
            </div>
          ) : (
            <div className="mt-10 w-full">
              <div className="mb-3 text-[11px] font-medium text-[#9C988D]">Recent cards</div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-4">
                {recent.map((c) => (
                  <RecentCard key={c.id} character={c} preset={presetMap.get(c.presetId)} onOpen={() => openCharacter(c.id)} />
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

/** Recent-character card: 4:3 portrait, name, preset. Click opens the character. */
function RecentCard({
  character,
  preset,
  onOpen,
}: {
  character: CharacterDraft;
  preset: CreatorPreset | undefined;
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="overflow-hidden rounded-xl border border-line bg-panel2 text-left transition-colors hover:border-[#363642]"
    >
      <div className="aspect-[4/3] w-full overflow-hidden bg-[#1C1C22]">
        <CharacterThumb
          character={character}
          className="h-full w-full rounded-none"
          initialsClassName="text-3xl"
          world={preset?.cardKind === 'world'}
        />
      </div>
      <div className="p-2.5">
        <div className="truncate text-[13px] text-[#ECEAE4]">{character.name || 'Unnamed Character'}</div>
        <div className="truncate text-[11px] text-[#706D64]">{preset?.name || 'Preset'}</div>
      </div>
    </button>
  );
}
