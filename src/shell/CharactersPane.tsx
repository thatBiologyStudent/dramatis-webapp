import { useState } from 'react';
import { Plus, Upload } from 'lucide-react';
import { Button } from '../ui';
import { useShell } from './ShellContext';
import { CharacterRows, CharacterSearch, filterCharacters, useCardImport, type CardKindFilter } from './characterShared';
import { SidebarFooter } from './SidebarFooter';

/** Phone "Characters" tab pane: new/import buttons, search + preset filter, character rows,
 *  pinned footer. Tapping a row opens that character in the Studio. */
export function CharactersPane() {
  const { characters, presets, activeCharacterId, openNewCharacterModal } = useShell();
  const [query, setQuery] = useState('');
  const [kindFilter, setKindFilter] = useState<CardKindFilter>('all');
  const { input: importInput, open: openImport, error: importError } = useCardImport();
  const shown = filterCharacters(characters, query, kindFilter, presets);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex min-h-0 flex-1 flex-col p-3">
        <div className="flex shrink-0 gap-2 pb-3">
          <Button
            variant="primary"
            size="sm"
            className="flex-1"
            icon={<Plus size={13} />}
            onClick={() => openNewCharacterModal()}
          >
            New card
          </Button>
          <Button variant="secondary" size="sm" className="flex-1" icon={<Upload size={13} />} onClick={openImport}>
            Import card
          </Button>
        </div>
        {importInput}
        {importError && (
          <p role="alert" className="shrink-0 pb-2 text-xs text-crimson">
            {importError}
          </p>
        )}
        <div className="shrink-0 pb-2">
          <CharacterSearch
            query={query}
            onQuery={setQuery}
            kind={kindFilter}
            onKind={setKindFilter}
          />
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
      <SidebarFooter settingsRow />
    </div>
  );
}
