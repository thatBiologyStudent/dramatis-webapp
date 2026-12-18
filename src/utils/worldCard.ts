/**
 * Portable world-card export, ported from Mezzanine's utils/portableWorld.ts.
 *
 * Mezzanine/FolioRP runs a world card as a narrator at chat time: the narrator rules, the NPC
 * roster and the known locations are added to the prompt by the app, and NPCs/locations live in
 * a FolioRP-only extension (`extensions.foliorp`). Other apps (Wyvern, SillyTavern, …) see none
 * of that, so this module writes those parts into the standard card fields every app reads:
 * - system prompt and post-history instructions carry the narrator rules;
 * - the description lists the world's people and places;
 * - every NPC and location becomes a named lorebook entry triggered by its name.
 *
 * The untouched originals are kept in `extensions.foliorp.portable`, and the generated lorebook
 * entries are marked, so importing the file back restores the world exactly.
 */
import type { CharacterDraft, CreatorPreset, DraftLocation, DraftNpc } from '../types';
import type { StandardizedCardFields } from './tokens';

/** Mezzanine's default world narrator prompt (services/llm/promptDefaults.ts). */
export const WORLD_MAIN_PROMPT =
  'You are the Game Master and narrator for the interactive world "{{char}}". Describe the environment vividly, portray NPCs consistently, and react naturally to {{user}}\'s choices. Never speak or act for {{user}}.';

/** Mezzanine's default speaker-section format instruction. */
export const WORLD_SPEAKER_INSTRUCTION =
  'Structure your reply into speaker sections. Start each section with the speaking or acting character\'s exact name in square brackets on its own line, e.g.\n[Kaelen Orlov]\nHe taps the chart. "We leave at slack tide."\nUse [Narrator] for pure scene narration. Never write a section for {{user}}.';

export const PORTABLE_CREATOR_NOTE =
  'World card exported from Dramatis. The AI narrates the world and plays every NPC; the people and places are listed in the description and have their own lorebook entries, triggered by their names.';

export type GeneratedEntrySource = 'npc' | 'location';

/** A character_book entry in the shape SillyTavern and Wyvern write. */
export interface PortableBookEntry {
  id: string;
  name: string;
  comment: string;
  keys: string[];
  secondary_keys: string[];
  content: string;
  enabled: boolean;
  constant: boolean;
  selective: boolean;
  case_sensitive: boolean;
  insertion_order: number;
  priority: number;
  position: 'before_char' | 'after_char';
  extensions: Record<string, unknown>;
}

/** The resolved standard fields a world export started from (kept in extensions.foliorp.portable). */
export interface WorldOriginals {
  description: string;
  personality: string;
  system_prompt: string;
  post_history_instructions: string;
}

/** Everything the portable writers need, in Dramatis shape. */
export interface WorldCardInput extends WorldOriginals {
  npcs: DraftNpc[];
  locations: DraftLocation[];
}

/** Words that are titles or articles, not names someone would be called by on their own. */
const NON_NAME_WORDS = new Set([
  'the', 'a', 'an', 'of', 'and', 'von', 'van', 'de', 'du', 'la', 'le',
  'sir', 'ser', 'dame', 'lord', 'lady', 'king', 'queen', 'prince', 'princess', 'duke', 'duchess',
  'baron', 'baroness', 'count', 'countess', 'captain', 'capt', 'commander', 'general', 'sergeant',
  'lieutenant', 'admiral', 'master', 'mistress', 'mister', 'mr', 'mrs', 'ms', 'miss', 'dr', 'doctor',
  'professor', 'father', 'mother', 'brother', 'sister', 'old', 'young', 'elder', 'saint', 'st',
  'high', 'grand', 'chief', 'mayor', 'magistrate', 'abbot', 'priest', 'priestess',
]);

/** Trigger words for an NPC: the full name, plus the first real name word ("Kaelen" for "Captain Kaelen Orlov"). */
export function npcKeys(name: string): string[] {
  const full = name.trim();
  if (!full) return [];
  const keys = [full];
  const words = full.split(/\s+/).map((w) => w.replace(/[^\p{L}\p{N}'’-]/gu, ''));
  const first = words.find((w) => w.length > 2 && !NON_NAME_WORDS.has(w.toLowerCase()));
  if (first && first.toLowerCase() !== full.toLowerCase()) keys.push(first);
  return keys;
}

/** Trigger words for a place: its name, and the name without a leading "The". */
export function locationKeys(name: string): string[] {
  const full = name.trim();
  if (!full) return [];
  const keys = [full];
  const bare = full.replace(/^the\s+/i, '');
  if (bare && bare.toLowerCase() !== full.toLowerCase()) keys.push(bare);
  return keys;
}

export function firstSentence(text: string, max = 160): string {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  const match = flat.match(/^.+?[.!?](?=\s|$)/);
  const sentence = match ? match[0] : flat;
  return sentence.length > max ? `${sentence.slice(0, max - 1).trimEnd()}…` : sentence;
}

function entry(
  id: string,
  name: string,
  keys: string[],
  content: string,
  source: GeneratedEntrySource | null,
  extra: Partial<PortableBookEntry> = {}
): PortableBookEntry {
  return {
    id,
    name,
    comment: '',
    keys,
    secondary_keys: [],
    content,
    enabled: true,
    constant: false,
    selective: false,
    case_sensitive: false,
    insertion_order: 100,
    priority: 10,
    position: 'before_char',
    extensions: {
      position: 0,
      depth: 4,
      role: 0,
      ...(source ? { foliorp: { generated: source } } : {}),
    },
    ...extra,
  };
}

export function mergeKeys(base: string[], extra?: string[]): string[] {
  const seen = new Set<string>();
  return [...base, ...(extra ?? [])].filter((k) => {
    const key = k.trim().toLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function npcEntry(npc: DraftNpc): PortableBookEntry {
  const lines = [`${npc.name}: ${npc.short_description.trim() || 'A person in this world.'}`];
  if (npc.visual_tags.trim()) lines.push(`Appearance: ${npc.visual_tags.trim()}`);
  return entry(`npc-${npc.id}`, npc.name, mergeKeys(npcKeys(npc.name), npc.keywords), lines.join('\n'), 'npc');
}

export function locationEntry(loc: DraftLocation): PortableBookEntry {
  const lines = [`${loc.name}: ${loc.description.trim() || 'A place in this world.'}`];
  if (loc.visual_tags?.trim()) lines.push(`Looks like: ${loc.visual_tags.trim()}`);
  return entry(`loc-${loc.id}`, loc.name, mergeKeys(locationKeys(loc.name), loc.keywords), lines.join('\n'), 'location');
}

/** The description other apps see: premise, rules, and who and what exists in the world. */
export function portableDescription(card: WorldCardInput): string {
  const parts: string[] = [
    `{{char}} is a whole world, not a single character. The AI is its narrator and plays every person in it except {{user}}.`,
  ];
  if (card.description.trim()) parts.push(`## World Premise\n${card.description.trim()}`);
  if (card.personality.trim()) parts.push(`## World Rules & Lore\n${card.personality.trim()}`);
  const npcs = card.npcs.filter((n) => n.name.trim());
  if (npcs.length > 0) {
    parts.push(
      `## People of this world\n${npcs
        .map((n) => `- ${n.name}${n.short_description.trim() ? `: ${firstSentence(n.short_description)}` : ''}`)
        .join('\n')}`
    );
  }
  const locs = (card.locations ?? []).filter((l) => l.name.trim());
  if (locs.length > 0) {
    parts.push(
      `## Places in this world\n${locs
        .map((l) => `- ${l.name}${l.description.trim() ? `: ${firstSentence(l.description)}` : ''}`)
        .join('\n')}`
    );
  }
  return parts.join('\n\n');
}

/** Narrator rules: the card's own system prompt, or the default world narrator prompt. */
export function portableSystemPrompt(card: WorldCardInput): string {
  const own = card.system_prompt.trim();
  return own || WORLD_MAIN_PROMPT;
}

/** Mezzanine's generated narrator-duty line (first paragraph of portable post-history). */
export const NARRATOR_DUTY_LINE =
  'You are the narrator of {{char}} and voice every person in it. Never write actions, words, thoughts or feelings for {{user}}.';

/** Mezzanine's generated canon line (second paragraph of portable post-history). */
export const CANON_LINE =
  'The people and places listed in the description, and the lore entries, are canon: keep their names, roles and looks consistent.';

export interface WorldExportOptions {
  /**
   * Include Mezzanine's speaker-section format instruction in post_history_instructions.
   * Defaults to true — the web tool exports world cards exactly like Mezzanine does.
   * A future Mezzanine-addon build passes `speakerFormat: false`, because Mezzanine
   * adds the speaker format itself at chat time and the card must not double it.
   */
  speakerFormat?: boolean;
}

/** Read last, right before the reply: narrator duty, canon, and the card's own instructions.
 *  With `speakerFormat` (default) the speaker-section instruction sits between canon and the
 *  card's own instructions — the same output as Mezzanine's portablePostHistory.
 *  Dramatis world cards always export with custom_prompts false. */
export function portablePostHistory(
  card: WorldCardInput,
  options: WorldExportOptions = {}
): string {
  const own = card.post_history_instructions.trim();
  const speakerFormat = options.speakerFormat ?? true;
  return [
    NARRATOR_DUTY_LINE,
    CANON_LINE,
    speakerFormat ? WORLD_SPEAKER_INSTRUCTION : '',
    own,
  ]
    .filter(Boolean)
    .join('\n\n');
}

/**
 * Compile a world draft to Mezzanine's portable world-card V2 format (pngCard.ts
 * worldCardToPortableV2): narrator rules and the people/places in the standard fields,
 * originals in extensions.foliorp.portable, full draft in extensions.dramatis.
 * `options` is passed through to portablePostHistory (see WorldExportOptions).
 */
export function compileWorldCardV2(
  character: CharacterDraft,
  preset: CreatorPreset,
  fields: StandardizedCardFields,
  options: WorldExportOptions = {}
) {
  const charName = character.name.trim() || 'Untitled World';
  const creatorName = preset.author?.trim() || 'Dramatis Creator';
  const originals: WorldOriginals = {
    description: fields.description,
    personality: fields.personality,
    system_prompt: fields.system_prompt,
    post_history_instructions: fields.post_history_instructions,
  };
  const input: WorldCardInput = {
    ...originals,
    npcs: character.npcs ?? [],
    locations: character.locations ?? [],
  };
  const namedNpcs = input.npcs.filter((n) => n.name.trim());
  const namedLocations = input.locations.filter((l) => l.name.trim());
  const entries = [...namedNpcs.map(npcEntry), ...namedLocations.map(locationEntry)];
  const now = Date.now();

  const data = {
    name: charName,
    description: portableDescription(input),
    personality: '',
    scenario: fields.scenario,
    first_mes: fields.first_mes,
    mes_example: fields.mes_example,
    creator_notes: fields.creator_notes.trim() || PORTABLE_CREATOR_NOTE,
    system_prompt: portableSystemPrompt(input),
    post_history_instructions: portablePostHistory(input, options),
    alternate_greetings: fields.alternate_greetings,
    creator: creatorName,
    character_version: '1.0',
    tags: fields.tags,
    character_book:
      entries.length > 0
        ? {
            name: `${charName} Lorebook`,
            description: '',
            scan_depth: 2,
            recursive_scanning: false,
            extensions: {},
            entries,
          }
        : undefined,
    extensions: {
      foliorp: {
        card_type: 'world',
        custom_prompts: false,
        message_style: 'prose',
        visual_tags: '',
        npcs: namedNpcs.map((n) => ({
          id: n.id,
          name: n.name,
          short_description: n.short_description,
          visual_tags: n.visual_tags,
          active_in_scene: true,
          keywords: n.keywords?.length ? n.keywords : undefined,
          created_at: now,
        })),
        locations: namedLocations.map((l) => ({
          id: l.id,
          name: l.name,
          description: l.description,
          visual_tags: l.visual_tags,
          keywords: l.keywords?.length ? l.keywords : undefined,
        })),
        portable: originals,
      },
      dramatis: {
        presetId: preset.id,
        presetName: preset.name,
        presetAuthor: creatorName,
        presetTheme: preset.theme,
        tagline: character.tagline,
        includeExtraStandardFields: Boolean(character.includeExtraStandardFields),
        fieldValues: character.values,
        standardOverrides: character.standardOverrides || {},
        cardKind: 'world',
        npcs: character.npcs ?? [],
        locations: character.locations ?? [],
      },
    },
  };

  return {
    spec: 'chara_card_v2',
    spec_version: '2.0',
    data,
  };
}

/* -------------------------------------------------------------------------- */
/* Import: parse a world card (Mezzanine foliorp or portable) into draft parts */
/* -------------------------------------------------------------------------- */

export interface ParsedWorldCard {
  premise: string;
  rules: string;
  scenario: string;
  firstMes: string;
  alternateGreetings: string[];
  systemPrompt: string;
  postHistory: string;
  tags: string[];
  npcs: DraftNpc[];
  locations: DraftLocation[];
}

function asRecord(v: unknown): Record<string, unknown> | null {
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function strList(v: unknown): string[] {
  return Array.isArray(v) ? v.filter((s): s is string => typeof s === 'string') : [];
}

/** Drop Mezzanine's generated narrator boilerplate paragraphs so they aren't doubled on re-export. */
function stripBoilerplate(text: string): string {
  const drop = new Set([NARRATOR_DUTY_LINE, CANON_LINE, WORLD_SPEAKER_INSTRUCTION]);
  return text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter((p) => p && !drop.has(p))
    .join('\n\n');
}

function sanitizeNpc(raw: unknown, i: number): DraftNpc | null {
  const e = asRecord(raw);
  if (!e) return null;
  const name = str(e.name).trim();
  if (!name) return null;
  return {
    id: str(e.id) || `npc-${Date.now()}-${i}`,
    name,
    short_description: str(e.short_description),
    visual_tags: str(e.visual_tags),
    keywords: strList(e.keywords),
  };
}

function sanitizeLocation(raw: unknown, i: number): DraftLocation | null {
  const e = asRecord(raw);
  if (!e) return null;
  const name = str(e.name).trim();
  if (!name) return null;
  return {
    id: str(e.id) || `loc-${Date.now()}-${i}`,
    name,
    description: str(e.description),
    visual_tags: str(e.visual_tags),
    keywords: strList(e.keywords),
  };
}

/** Split a portable description at its `## ` headings; the preamble before the first heading is dropped. */
function splitPortableDescription(description: string): Map<string, string> {
  const sections = new Map<string, string>();
  let current = '';
  let buf: string[] = [];
  const flush = () => {
    if (current) sections.set(current, buf.join('\n').trim());
    buf = [];
  };
  for (const line of description.split('\n')) {
    const m = line.match(/^##\s+(.+?)\s*$/);
    if (m) {
      flush();
      current = m[1];
    } else {
      buf.push(line);
    }
  }
  flush();
  return sections;
}

/** Names listed under a "## People/Places of this world" heading ("- Name: description" lines). */
function listedNames(section: string | undefined): Set<string> {
  const names = new Set<string>();
  if (!section) return names;
  for (const line of section.split('\n')) {
    const m = line.match(/^\s*-\s+([^:]+?)\s*:/) ?? line.match(/^\s*-\s+(.+?)\s*$/);
    if (m) names.add(m[1].trim().toLowerCase());
  }
  return names;
}

/**
 * Parse a world card that has no Dramatis extension:
 * (a) a Mezzanine card (extensions.foliorp.card_type === 'world') — rosters from
 *     foliorp.npcs/locations, originals from foliorp.portable when present;
 * (b) a portable world from another app — description split at its `## ` headings,
 *     lorebook entries classified into people/places by their Appearance:/Looks like: lines
 *     or by the People/Places lists in the description.
 * Returns null when the card is not a world card. Mezzanine's generated narrator
 * boilerplate is stripped so it isn't doubled on re-export.
 */
export function parseWorldCard(data: unknown): ParsedWorldCard | null {
  const d = asRecord(data);
  if (!d || typeof d.name !== 'string') return null;
  const foliorp = asRecord(asRecord(d.extensions)?.foliorp);
  const isMezzanineWorld = foliorp?.card_type === 'world';
  const description = str(d.description);
  const isPortableWorld =
    description.startsWith('{{char}} is a whole world') || description.includes('## World Premise');
  if (!isMezzanineWorld && !isPortableWorld) return null;

  let premise = '';
  let rules = '';
  let systemPrompt = str(d.system_prompt);
  let postHistory = str(d.post_history_instructions);
  let npcs: DraftNpc[] = [];
  let locations: DraftLocation[] = [];

  if (isMezzanineWorld) {
    const portable = asRecord(foliorp?.portable);
    premise = portable ? str(portable.description) : description;
    rules = portable ? str(portable.personality) : str(d.personality);
    systemPrompt = portable ? str(portable.system_prompt) : systemPrompt;
    postHistory = portable ? str(portable.post_history_instructions) : postHistory;
    npcs = (Array.isArray(foliorp?.npcs) ? foliorp.npcs : [])
      .map(sanitizeNpc)
      .filter((n): n is DraftNpc => n !== null);
    locations = (Array.isArray(foliorp?.locations) ? foliorp.locations : [])
      .map(sanitizeLocation)
      .filter((l): l is DraftLocation => l !== null);
  } else {
    const sections = splitPortableDescription(description);
    premise = sections.get('World Premise') ?? '';
    rules = sections.get('World Rules & Lore') ?? '';
    const peopleNames = listedNames(sections.get('People of this world'));
    const placeNames = listedNames(sections.get('Places in this world'));
    const book = asRecord(d.character_book);
    const entries = Array.isArray(book?.entries) ? book.entries : [];
    entries.forEach((raw, i) => {
      const e = asRecord(raw);
      if (!e) return;
      const content = str(e.content);
      const keys = strList(e.keys);
      const name = str(e.name).trim() || keys[0] || '';
      if (!name) return;
      const lines = content.split('\n');
      const looksLine = lines.find((l) => l.trimStart().startsWith('Looks like:'));
      const appearanceLine = lines.find((l) => l.trimStart().startsWith('Appearance:'));
      const lname = name.toLowerCase();
      const isPlace = Boolean(looksLine) || placeNames.has(lname);
      const isPerson = !isPlace && (Boolean(appearanceLine) || peopleNames.has(lname));
      if (!isPlace && !isPerson) return;
      const visualLine = isPlace ? looksLine : appearanceLine;
      const visualTags = visualLine
        ? visualLine.trim().replace(/^(Looks like|Appearance):\s*/, '')
        : '';
      let desc = content;
      if (desc.startsWith(`${name}:`)) desc = desc.slice(name.length + 1).trimStart();
      if (visualLine) desc = desc.split('\n').filter((l) => l !== visualLine).join('\n');
      desc = desc.trim();
      if (isPlace) {
        locations.push({
          id: str(e.id) || `loc-${Date.now()}-${i}`,
          name,
          description: desc,
          visual_tags: visualTags,
          keywords: keys,
        });
      } else {
        npcs.push({
          id: str(e.id) || `npc-${Date.now()}-${i}`,
          name,
          short_description: desc,
          visual_tags: visualTags,
          keywords: keys,
        });
      }
    });
  }

  postHistory = stripBoilerplate(postHistory);
  if (systemPrompt.trim() === WORLD_MAIN_PROMPT) systemPrompt = '';

  return {
    premise: premise.trim(),
    rules: rules.trim(),
    scenario: str(d.scenario).trim(),
    firstMes: str(d.first_mes).trim(),
    alternateGreetings: strList(d.alternate_greetings)
      .map((g) => g.trim())
      .filter(Boolean),
    systemPrompt: systemPrompt.trim(),
    postHistory: postHistory.trim(),
    tags: strList(d.tags)
      .map((t) => t.trim())
      .filter(Boolean),
    npcs,
    locations,
  };
}
