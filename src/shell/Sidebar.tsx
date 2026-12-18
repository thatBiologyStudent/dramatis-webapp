import { useState } from 'react';
import { Layers, PanelLeftClose, Plus, Upload } from 'lucide-react';
import type { CharacterDraft } from '../types';
import { withBase } from '../utils/base';
import { Button, cx } from '../ui';
import { useShell } from './ShellContext';
import {
  CharacterRows,
  CharacterSearch,
  CharacterThumb,
  filterCharacters,
  useCardImport,
  type CardKindFilter,
} from './characterShared';
import { SidebarFooter } from './SidebarFooter';

const LOGO = '/logo.webp';

/**
 * Desktop characters sidebar (Mezzanine look): brand, new/import/presets + search, character
 * list, pinned footer. Collapsed (AppShell state, Ctrl+B): a 56px rail — logo (click expands),
 * New card, character portrait thumbnails, and an icon-only footer.
 *
 * Alignment contract: the sidebar header row, the rail logo row and the centre headers are all
 * exactly 57px tall including their border-b, so the borders sit on the same y. Panel colours
 * (Mezzanine): sidebar/rail #101014, centre header #0F0F13, centre content #0B0B0D (body).
 */
export function Sidebar({ collapsed, onToggle }: { collapsed: boolean; onToggle: () => void }) {
  const { characters, presets, activeCharacterId, view, setView, openNewCharacterModal } = useShell();
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<CardKindFilter>('all');
  const { input: importInput, open: openImport, error: importError } = useCardImport();
  // collapsed: the rail shows all characters (the search box is hidden, so ignore its filters)
  const shown = collapsed ? characters : filterCharacters(characters, query, kindFilter, presets);

  return (
    <aside
      className={cx(
        'flex h-full shrink-0 flex-col border-r border-[#23232B] bg-[#101014] transition-[width] duration-150',
        collapsed ? 'w-14' : 'w-[276px]'
      )}
    >
      {collapsed ? (
        <>
          {/* logo row: 57px incl. border, matching the centre headers; logo centred in a 36px slot (click expands) */}
          <div className="flex h-[57px] shrink-0 items-center justify-center border-b border-[#23232B]">
            <button
              type="button"
              title="Expand sidebar (Ctrl+B)"
              aria-label="Expand sidebar"
              onClick={onToggle}
              className="flex h-9 w-9 items-center justify-center rounded-lg transition-colors hover:bg-panel2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
            >
              <img src={withBase(LOGO)} alt="" className="h-7 w-auto" />
            </button>
          </div>
          {/* New card + portraits: one flow, 8px gaps */}
          <div className="no-scrollbar flex min-h-0 flex-1 flex-col items-center gap-2 overflow-y-auto px-2 pt-2.5 pb-2">
            {/* 36×36 amber slot — plain button with the primary style's exact classes
                (the kit Button's iconOnly sizes are fixed at 28/32px) */}
            <button
              type="button"
              title="New card"
              aria-label="New card"
              onClick={() => openNewCharacterModal()}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-accent text-[#1A1208] transition-colors hover:bg-accent2 focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
            >
              <Plus size={16} />
            </button>
            {shown.map((c) => (
              <RailCharacterThumb key={c.id} character={c} active={c.id === activeCharacterId} />
            ))}
          </div>
          <div className="shrink-0 px-2.5 pb-2.5">
            <SidebarFooter rail />
          </div>
        </>
      ) : (
        <>
          {/* brand row: 57px incl. border, matching the centre headers */}
          <div className="flex h-[57px] shrink-0 items-center gap-2.5 border-b border-[#23232B] px-4">
            <img src={withBase(LOGO)} alt="" className="h-7 w-auto" />
            <span className="font-display text-lg font-semibold tracking-tight">Dramatis</span>
            <Button
              variant="ghost"
              size="sm"
              iconOnly
              icon={<PanelLeftClose size={15} />}
              title="Collapse sidebar (Ctrl+B)"
              aria-label="Collapse sidebar"
              onClick={onToggle}
              className="ml-auto"
            />
          </div>

          {/* actions block (Mezzanine): New card, Import card/Presets, search */}
          <div className="space-y-2.5 border-b border-[#23232B] px-3.5 py-3">
            <button
              type="button"
              onClick={() => openNewCharacterModal()}
              className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-[#D99B3E] px-3 py-2 text-xs font-semibold text-[#0B0B0D] transition-colors hover:bg-[#E5AB52] focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
            >
              <Plus className="h-3.5 w-3.5" /> New card
            </button>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={openImport}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-[#2A2A34] bg-[#17171D] px-2 py-1.5 text-xs font-medium text-[#CFCBC0] transition-colors hover:bg-[#202028] hover:text-[#ECEAE4] focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none"
              >
                <Upload className="h-3.5 w-3.5 text-accent" /> Import card
              </button>
              <button
                type="button"
                onClick={() => setView('presets')}
                className={cx(
                  'flex flex-1 items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none',
                  view === 'presets'
                    ? 'border-[#D99B3E] bg-[#1F1A12] text-[#F6E8CC]'
                    : 'border-[#2A2A34] bg-[#17171D] text-[#CFCBC0] hover:bg-[#202028] hover:text-[#ECEAE4]'
                )}
              >
                <Layers className="h-3.5 w-3.5 text-accent" /> Presets
              </button>
            </div>
            {importInput}
            {importError && (
              <p role="alert" className="text-xs leading-relaxed text-crimson">
                {importError}
              </p>
            )}
            <CharacterSearch
              query={query}
              onQuery={setQuery}
              kind={kindFilter}
              onKind={setKindFilter}
            />
          </div>

          {/* list block (Mezzanine): label row + scrollable rows */}
          <div className="flex min-h-0 flex-1 flex-col px-2.5 py-2.5">
            <div className="mb-1.5 flex shrink-0 items-center justify-between px-1.5">
              <span className="text-[11px] font-medium text-[#9C988D]">Library</span>
              <span className="font-mono text-[11px] text-[#706D64] tabular-nums">{shown.length}</span>
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto">
              <CharacterRows
                characters={shown}
                presets={presets}
                activeId={activeCharacterId}
                emptyText={
                  query.trim() || kindFilter !== 'all'
                    ? 'No cards match your filters.'
                    : 'No cards yet.'
                }
              />
            </div>
          </div>

          <SidebarFooter />
        </>
      )}
    </aside>
  );
}

/**
 * Collapsed-rail character entry: 36×36 portrait, click opens the character in the Studio.
 * Active/inactive keep the same outer size — the ring is an inset overlay span,
 * never an outer ring that would grow the slot.
 */
function RailCharacterThumb({ character, active }: { character: CharacterDraft; active: boolean }) {
  const { openCharacter, presets } = useShell();
  const preset = presets.find((p) => p.id === character.presetId);
  return (
    <button
      type="button"
      title={character.name}
      onClick={() => openCharacter(character.id)}
      className="group relative block h-9 w-9 shrink-0 overflow-hidden rounded-lg"
    >
      <CharacterThumb
        character={character}
        size={36}
        className="rounded-lg"
        world={preset?.cardKind === 'world'}
      />
      <span
        className={cx(
          'pointer-events-none absolute inset-0 rounded-lg transition-shadow',
          active ? 'ring-2 ring-inset ring-accent' : 'ring-1 ring-inset ring-line group-hover:ring-zinc-500'
        )}
      />
    </button>
  );
}
