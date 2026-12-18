import { useMemo, useRef, useState } from 'react';
import { Copy, Download, Globe, ImageDown, MoreHorizontal, Search, Trash2 } from 'lucide-react';
import type { CharacterDraft, CreatorPreset } from '../types';
import {
  compileCharacterCardV2,
  getEffectivePresetFields,
  isFieldFilled,
} from '../utils/tokens';
import { downloadCharacterPng, imageFileToStoredPortrait, renderCharacterPngCard } from '../utils/pngCard';
import { extractCharaJsonFromPng } from '../utils/templateExtractor';
import { withBase } from '../utils/base';
import { IS_ADDON } from '../config';
import { pickFileViaHost, saveBytesViaHost, saveTextFileViaHost } from '../addon/actions';
import { Button, cx } from '../ui';
import { useShell } from './ShellContext';

/** Decode a data URL to bytes (addon file picks come back as data URLs). */
function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.slice(dataUrl.indexOf(',') + 1);
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** Step progress, computed the same way CharacterLibrary did. */
export function characterProgress(character: CharacterDraft, preset: CreatorPreset | undefined) {
  const fields = preset
    ? getEffectivePresetFields(preset, Boolean(character.includeExtraStandardFields))
    : [];
  const total = fields.length;
  const filled = fields.filter((f) => isFieldFilled(character, f)).length;
  return { filled, total };
}

/** Card-kind filter for the sidebar/phone list (Mezzanine LibrarySidebar: All · Characters · Worlds). */
export type CardKindFilter = 'all' | 'character' | 'world';

/** Name/tagline search + card-kind filter. A draft's kind comes from its preset's cardKind
 *  (absent = character). */
export function filterCharacters(
  characters: CharacterDraft[],
  query: string,
  kind: CardKindFilter,
  presets: CreatorPreset[]
): CharacterDraft[] {
  const q = query.trim().toLowerCase();
  const kindOf = new Map(presets.map((p) => [p.id, p.cardKind === 'world' ? 'world' : 'character']));
  return characters.filter((c) => {
    if (kind !== 'all' && (kindOf.get(c.presetId) ?? 'character') !== kind) return false;
    if (!q) return true;
    return c.name.toLowerCase().includes(q) || c.tagline.toLowerCase().includes(q);
  });
}

/** V2 card import (PNG with an embedded card, or .json) — the handler CharacterLibrary used.
 *  Returns the hidden file input, an open() trigger and the last error message. */
export function useCardImport() {
  const { importV2Card } = useShell();
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.type === 'image/png' || /\.png$/i.test(file.name)) {
      e.target.value = '';
      void (async () => {
        const json = extractCharaJsonFromPng(await file.arrayBuffer());
        if (!json) {
          setError('This PNG has no character card inside. Use a character card PNG or a .json card.');
          return;
        }
        const avatar = await imageFileToStoredPortrait(file).catch(() => '');
        const res = importV2Card(json, avatar || undefined);
        setError(res.ok ? null : res.error || 'Could not import this character card.');
      })();
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      const res = importV2Card(content);
      setError(res.ok ? null : res.error || 'Could not import Character Card V2 JSON.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const input = (
    <input
      ref={fileRef}
      type="file"
      accept=".json,.png,application/json,image/png"
      onChange={handleFile}
      className="hidden"
    />
  );

  /** Addon build: file inputs are unreliable in the sandboxed frame, so the
   *  host's file dialog picks the card (PNG as data URL, JSON as text). */
  const openAddonPicker = () => {
    void (async () => {
      try {
        const picked = await pickFileViaHost(['.png', '.json'], 'dataUrl');
        if (!picked?.dataUrl) return;
        const bytes = dataUrlToBytes(picked.dataUrl);
        if (/\.png$/i.test(picked.name) || picked.dataUrl.startsWith('data:image/png')) {
          const json = extractCharaJsonFromPng(bytes.buffer as ArrayBuffer);
          if (!json) {
            setError('This PNG has no character card inside. Use a character card PNG or a .json card.');
            return;
          }
          const avatar = await imageFileToStoredPortrait(
            new Blob([bytes as Uint8Array<ArrayBuffer>], { type: 'image/png' })
          ).catch(() => '');
          const res = importV2Card(json, avatar || undefined);
          setError(res.ok ? null : res.error || 'Could not import this character card.');
          return;
        }
        const text = new TextDecoder().decode(bytes);
        const res = importV2Card(text);
        setError(res.ok ? null : res.error || 'Could not import Character Card V2 JSON.');
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Could not read that file.');
      }
    })();
  };

  return {
    input,
    open: () => {
      if (IS_ADDON) {
        openAddonPicker();
        return;
      }
      fileRef.current?.click();
    },
    error,
  };
}

/** Search input + Mezzanine-style filter track (All · Characters · Worlds). */
export function CharacterSearch({
  query,
  onQuery,
  kind,
  onKind,
}: {
  query: string;
  onQuery: (q: string) => void;
  kind: CardKindFilter;
  onKind: (k: CardKindFilter) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="relative">
        <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#706D64]" />
        <input
          className="w-full rounded-lg border border-[#24242E] bg-[#141419] py-1.5 pr-3 pl-8 text-xs text-[#ECEAE4] placeholder:text-[#706D64] focus:border-[#D99B3E]/70 focus:outline-none"
          placeholder="Search cards"
          value={query}
          onChange={(e) => onQuery(e.target.value)}
        />
      </div>
      {/* Mezzanine LibrarySidebar filter track (exact classes) */}
      <div
        role="tablist"
        aria-label="Filter cards"
        className="grid grid-cols-3 gap-1 rounded-lg bg-[#16161C] p-0.5"
      >
        {(
          [
            ['all', 'All'],
            ['character', 'Characters'],
            ['world', 'Worlds'],
          ] as const
        ).map(([value, label]) => {
          const selected = kind === value;
          return (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={selected}
              onClick={() => onKind(value)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium whitespace-nowrap transition-colors ${
                selected ? 'bg-[#24242E] text-[#ECEAE4]' : 'text-[#9C988D] hover:text-[#ECEAE4]'
              }`}
            >
              {label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Square portrait with an initials fallback (same idea as AvatarFrame, row-sized).
 *  World cards without a portrait show a globe instead of initials. */
export function CharacterThumb({
  character,
  size,
  className,
  initialsClassName,
  world,
}: {
  character: CharacterDraft;
  size?: number;
  className?: string;
  initialsClassName?: string;
  world?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const initials = (character.name || 'C')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('');
  const showImg = Boolean(character.avatarUrl) && !failed;

  return (
    <div
      className={cx('shrink-0 overflow-hidden rounded-lg bg-[#1C1C22]', className)}
      style={size ? { width: size, height: size } : undefined}
    >
      {showImg ? (
        <img
          src={withBase(character.avatarUrl)}
          alt=""
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover object-[50%_22%]"
        />
      ) : world ? (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1C1C22] to-[#16161B] text-accent">
          <Globe size={Math.round((size ?? 28) * 0.45)} />
        </div>
      ) : (
        <div
          className={cx(
            'flex h-full w-full items-center justify-center bg-gradient-to-br from-[#1C1C22] to-[#16161B] font-display font-semibold text-zinc-300 select-none',
            initialsClassName ?? 'text-[13px]'
          )}
        >
          {initials || '?'}
        </div>
      )}
    </div>
  );
}

/** Scrollable-list content: character rows + empty text. Consumers own the scroll container. */
export function CharacterRows({
  characters,
  presets,
  activeId,
  emptyText,
}: {
  characters: CharacterDraft[];
  presets: CreatorPreset[];
  activeId?: string;
  emptyText: string;
}) {
  const presetMap = useMemo(() => new Map(presets.map((p) => [p.id, p])), [presets]);
  return (
    <>
      {characters.map((c) => (
        <CharacterRow
          key={c.id}
          character={c}
          preset={presetMap.get(c.presetId) ?? presets[0]}
          active={c.id === activeId}
        />
      ))}
      {characters.length === 0 && <p className="px-2 py-3 text-xs text-muted">{emptyText}</p>}
    </>
  );
}

/** One character row: 34px portrait, name, "preset · x/y steps", hover "…" menu. */
export function CharacterRow({
  character,
  preset,
  active,
}: {
  character: CharacterDraft;
  preset: CreatorPreset | undefined;
  active: boolean;
}) {
  const { openCharacter, duplicateCharacter, deleteCharacter, saveToMezzanine } = useShell();
  const [menu, setMenu] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const { filled, total } = characterProgress(character, preset);

  const closeMenu = () => {
    setMenu(false);
    setConfirmDelete(false);
  };

  const exportV2 = () => {
    if (!preset) return;
    const json = JSON.stringify(compileCharacterCardV2(character, preset), null, 2);
    const slug = (character.name || 'character')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/(^-|-$)/g, '');
    if (IS_ADDON) {
      // Anchor downloads are blocked in the sandbox: host save dialog instead.
      void saveTextFileViaHost(`${slug || 'character'}.card-v2.json`, json);
      return;
    }
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${slug || 'character'}.card-v2.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const exportPng = async () => {
    if (!preset) return;
    if (IS_ADDON) {
      const { bytes, filename } = await renderCharacterPngCard({
        card: compileCharacterCardV2(character, preset),
        avatarSrc: character.avatarUrl ? withBase(character.avatarUrl) : undefined,
        name: character.name,
      });
      await saveBytesViaHost(filename, bytes, 'image/png');
      return;
    }
    await downloadCharacterPng({
      card: compileCharacterCardV2(character, preset),
      avatarSrc: character.avatarUrl ? withBase(character.avatarUrl) : undefined,
      name: character.name,
    });
  };

  return (
    <div className="group relative">
      <button
        type="button"
        onClick={() => openCharacter(character.id)}
        className={cx(
          'flex w-full items-center gap-2 rounded-lg py-1.5 pr-7 pl-2 text-left transition-colors',
          active ? 'bg-[#1F1A12] shadow-[inset_2px_0_0_#D99B3E]' : 'hover:bg-panel2'
        )}
      >
        <CharacterThumb character={character} size={34} world={preset?.cardKind === 'world'} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] text-[#ECEAE4]">{character.name || 'Unnamed Character'}</div>
          <div className="truncate text-[11px] text-[#706D64]">
            {preset?.name || 'Preset'} · {filled}/{total} steps
          </div>
        </div>
      </button>
      <button
        type="button"
        className={cx(
          'absolute top-1/2 right-1 -translate-y-1/2 rounded-md p-1 text-muted transition hover:bg-panel2 hover:text-[#ECEAE4]',
          'touch-show opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
          menu && 'opacity-100'
        )}
        onClick={() => setMenu((m) => !m)}
        aria-label={`Actions for ${character.name}`}
      >
        <MoreHorizontal size={15} />
      </button>
      {menu && (
        <div
          className="absolute top-full right-0 z-20 mt-0.5 w-44 rounded-lg border border-line bg-panel2 p-1 shadow-xl"
          onMouseLeave={closeMenu}
        >
          {confirmDelete ? (
            <div className="px-2 py-1.5">
              <p className="text-xs text-[#ECEAE4]">Delete {character.name || 'this character'}?</p>
              <div className="mt-1.5 flex gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="flex-1 text-crimson"
                  muteIcon
                  onClick={() => {
                    deleteCharacter(character.id);
                    closeMenu();
                  }}
                >
                  Delete
                </Button>
                <Button variant="ghost" size="sm" className="flex-1" muteIcon onClick={() => setConfirmDelete(false)}>
                  Cancel
                </Button>
              </div>
            </div>
          ) : (
            <>
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                icon={<Copy size={13} />}
                onClick={() => {
                  duplicateCharacter(character.id);
                  closeMenu();
                }}
              >
                Duplicate
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                icon={<ImageDown size={13} />}
                onClick={() => {
                  closeMenu();
                  void exportPng();
                }}
              >
                Export PNG card
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start"
                icon={<Download size={13} />}
                onClick={() => {
                  closeMenu();
                  exportV2();
                }}
              >
                Export V2 JSON
              </Button>
              {IS_ADDON && saveToMezzanine && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="w-full justify-start"
                  icon={<Download size={13} />}
                  onClick={() => {
                    closeMenu();
                    void saveToMezzanine(character);
                  }}
                >
                  Save to Mezzanine
                </Button>
              )}
              <Button
                variant="ghost"
                size="sm"
                className="w-full justify-start text-crimson"
                icon={<Trash2 size={13} />}
                muteIcon
                onClick={() => setConfirmDelete(true)}
              >
                Delete
              </Button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
