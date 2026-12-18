import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import type { CharacterDraft, DraftLocation, DraftNpc, PresetField } from '../types';
import { Button, Field, Input, Textarea } from '../ui';

interface RosterEditorProps {
  character: CharacterDraft;
  field: PresetField;
  onUpdateCharacter: (updater: (prev: CharacterDraft) => CharacterDraft) => void;
}

/** Ids for roster entries: crypto.randomUUID() with a Date.now() fallback. */
export function newRosterId(): string {
  try {
    return crypto.randomUUID();
  } catch {
    return `id-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  }
}

interface EntryPatch {
  name?: string;
  description?: string;
  visual_tags?: string;
  keywords?: string[];
}

/** Comma-separated trigger words; keeps a local draft so typed commas are not eaten by re-parsing. */
function KeywordsInput({
  keywords,
  onChange,
}: {
  keywords?: string[];
  onChange: (next: string[]) => void;
}) {
  const [text, setText] = useState((keywords ?? []).join(', '));
  return (
    <Input
      value={text}
      onChange={(e) => {
        setText(e.target.value);
        onChange(
          e.target.value
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean)
        );
      }}
      placeholder="e.g. kaelen, captain, orlov"
    />
  );
}

/**
 * Editor for roster steps ('npcs' / 'locations'): edits character.npcs / character.locations
 * directly instead of values[field.id]. Exported to Mezzanine world cards via utils/worldCard.
 */
export function RosterEditor({ character, field, onUpdateCharacter }: RosterEditorProps) {
  const isNpc = field.fieldType === 'npcs';
  const entries: (DraftNpc | DraftLocation)[] = isNpc
    ? character.npcs ?? []
    : character.locations ?? [];
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const noun = isNpc ? 'person' : 'place';
  const nounPlural = isNpc ? 'people' : 'places';

  const setEntries = (next: (DraftNpc | DraftLocation)[]) => {
    onUpdateCharacter((prev) => {
      const stamp = { updatedAt: new Date().toISOString() };
      return isNpc
        ? { ...prev, ...stamp, npcs: next as DraftNpc[] }
        : { ...prev, ...stamp, locations: next as DraftLocation[] };
    });
  };

  const patchEntry = (id: string, patch: EntryPatch) => {
    onUpdateCharacter((prev) => {
      const stamp = { updatedAt: new Date().toISOString() };
      if (isNpc) {
        return {
          ...prev,
          ...stamp,
          npcs: (prev.npcs ?? []).map((n) =>
            n.id === id
              ? {
                  ...n,
                  name: patch.name ?? n.name,
                  short_description: patch.description ?? n.short_description,
                  visual_tags: patch.visual_tags ?? n.visual_tags,
                  keywords: patch.keywords ?? n.keywords,
                }
              : n
          ),
        };
      }
      return {
        ...prev,
        ...stamp,
        locations: (prev.locations ?? []).map((l) =>
          l.id === id
            ? {
                ...l,
                name: patch.name ?? l.name,
                description: patch.description ?? l.description,
                visual_tags: patch.visual_tags ?? l.visual_tags,
                keywords: patch.keywords ?? l.keywords,
              }
            : l
        ),
      };
    });
  };

  const addEntry = () => {
    const id = newRosterId();
    const blank = isNpc
      ? { id, name: '', short_description: '', visual_tags: '', keywords: [] }
      : { id, name: '', description: '', visual_tags: '', keywords: [] };
    setEntries([...entries, blank]);
    setExpandedId(id);
    setConfirmDeleteId(null);
  };

  const removeEntry = (id: string) => {
    setEntries(entries.filter((e) => e.id !== id));
    if (expandedId === id) setExpandedId(null);
    setConfirmDeleteId(null);
  };

  const addButton = (
    <Button variant="secondary" size="sm" icon={<Plus size={14} />} onClick={addEntry}>
      Add {noun}
    </Button>
  );

  if (entries.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-[#262630] bg-[#111116] p-6 text-center">
        <p className="text-xs leading-relaxed text-[#9C988D]">
          {field.promptHint || `Add the ${nounPlural} of this world.`}
        </p>
        <div className="mt-3 flex justify-center">{addButton}</div>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {entries.map((entry) => {
        const description =
          'short_description' in entry ? entry.short_description : entry.description;
        const expanded = expandedId === entry.id;
        const confirming = confirmDeleteId === entry.id;
        return (
          <div key={entry.id} className="card">
            {expanded ? (
              <div className="space-y-3 p-3.5">
                <Field label="Name">
                  <Input
                    value={entry.name}
                    onChange={(e) => patchEntry(entry.id, { name: e.target.value })}
                    placeholder={isNpc ? 'e.g. Captain Kaelen Orlov' : 'e.g. The Salt Markets'}
                  />
                </Field>
                <Field label={isNpc ? 'Who they are' : 'What it is'}>
                  <Textarea
                    rows={3}
                    value={description}
                    onChange={(e) => patchEntry(entry.id, { description: e.target.value })}
                    placeholder={
                      isNpc
                        ? 'Role in the world, personality, how they behave…'
                        : 'What happens here, what it looks and feels like…'
                    }
                  />
                </Field>
                <Field label={isNpc ? 'Appearance' : 'Looks like'}>
                  <Input
                    value={entry.visual_tags ?? ''}
                    onChange={(e) => patchEntry(entry.id, { visual_tags: e.target.value })}
                    placeholder="Visual tags for portraits and scenes"
                  />
                </Field>
                <Field label="Trigger words" hint="The name always triggers it.">
                  <KeywordsInput
                    key={entry.id}
                    keywords={entry.keywords}
                    onChange={(k) => patchEntry(entry.id, { keywords: k })}
                  />
                </Field>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Button variant="ghost" size="sm" muteIcon onClick={() => setExpandedId(null)}>
                    Done
                  </Button>
                  {confirming ? (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs text-[#ECEAE4]">
                        Delete {entry.name.trim() || `this ${noun}`}?
                      </span>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-crimson"
                        muteIcon
                        onClick={() => removeEntry(entry.id)}
                      >
                        Delete
                      </Button>
                      <Button variant="ghost" size="sm" muteIcon onClick={() => setConfirmDeleteId(null)}>
                        Cancel
                      </Button>
                    </div>
                  ) : (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={<Trash2 size={13} />}
                      className="text-crimson"
                      muteIcon
                      onClick={() => setConfirmDeleteId(entry.id)}
                    >
                      Delete
                    </Button>
                  )}
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setExpandedId(entry.id);
                  setConfirmDeleteId(null);
                }}
                className="block w-full rounded-xl px-3.5 py-3 text-left transition-colors hover:bg-panel2"
              >
                <span className="block truncate text-[13px] font-semibold text-[#ECEAE4]">
                  {entry.name.trim() || `Unnamed ${noun}`}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-[#9C988D]">
                  {description.trim() || 'No description yet.'}
                </span>
              </button>
            )}
          </div>
        );
      })}
      {addButton}
    </div>
  );
}
