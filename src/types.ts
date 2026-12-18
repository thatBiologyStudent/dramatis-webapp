export type FieldType = 'short_text' | 'long_text' | 'traits' | 'dialogue' | 'list' | 'npcs' | 'locations';

export type CardKind = 'character' | 'world';

export type CardSlot =
  | 'name'
  | 'description'
  | 'personality'
  | 'scenario'
  | 'first_mes'
  | 'mes_example'
  | 'character_note'
  | 'creator_notes'
  | 'system_prompt'
  | 'post_history_instructions'
  | 'alternate_greetings'
  | 'tags'
  | 'npcs'
  | 'locations'
  | 'custom';

export type OutputFormat = 'bracketed' | 'markdown' | 'plist' | 'wpp' | 'plain';

export interface PresetField {
  id: string;
  key: string;
  label: string;
  stage: string;
  fieldType: FieldType;
  cardMapping: CardSlot;
  promptHint: string;
  aiSystemDirective: string;
  placeholder: string;
  /** Pre-filled editable starter structure inserted into the field so creators don't have to retype labels */
  initialTemplate?: string;
  tokenTarget: number;
  required?: boolean;
  /** When formatStyle is 'bracketed', puts value on same line as [Label: value] instead of [Label:\nvalue] */
  bracketInline?: boolean;
  /** When true, emits the user's text directly without adding an outer [Label: ...] wrapper */
  rawBlock?: boolean;
  /** Marks dynamically added standard fields when user enables missing standard structures */
  isStandardExtra?: boolean;
  /** When true, the initialTemplate is a ready-to-run fill-in-the-blanks prompt always included in export */
  fillInTheBlanks?: boolean;
}

export type CommunityStatus = 'pending' | 'approved' | 'rejected';

export interface DiscordUser {
  id: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  isAdmin: boolean;
  isVerifiedCreator: boolean;
}

export interface ServerCommunityStatus {
  discordAuthConfigured: boolean;
  webhookConfigured: boolean;
  databaseMode: 'postgres' | 'local';
}

export interface CreatorPreset {
  id: string;
  name: string;
  author: string;
  authorAvatar?: string;
  authorUrl?: string;
  authorPlatform?: string;
  theme: string;
  description: string;
  formatStyle: OutputFormat;
  /** 'world' presets build world cards (people + places rosters); absent = character preset. */
  cardKind?: CardKind;
  isBuiltIn?: boolean;
  isCommunity?: boolean;
  communityStatus?: CommunityStatus;
  ownerDiscordId?: string;
  ownerUsername?: string;
  verificationCode?: string;
  reviewNote?: string;
  /** On a local preset: id of the online copy waiting for review. The local copy is replaced once that goes live. */
  submittedAs?: string;
  updatedAt: string;
  fields: PresetField[];
}

export type StandardCardOverrideKey =
  | 'description'
  | 'personality'
  | 'scenario'
  | 'first_mes'
  | 'mes_example'
  | 'character_note'
  | 'creator_notes'
  | 'system_prompt'
  | 'post_history_instructions'
  | 'tags';

export interface DraftNpc {
  id: string;
  name: string;
  short_description: string;
  visual_tags: string;
  keywords?: string[];
}

export interface DraftLocation {
  id: string;
  name: string;
  description: string;
  visual_tags?: string;
  keywords?: string[];
}

export interface CharacterDraft {
  id: string;
  name: string;
  tagline: string;
  presetId: string;
  avatarUrl: string;
  values: Record<string, string>;
  standardOverrides?: Partial<Record<StandardCardOverrideKey, string>>;
  /** When true, appends bit-by-bit steps for standard Character JSON fields omitted by the active preset */
  includeExtraStandardFields?: boolean;
  /** Injection depth for extensions.depth_prompt (Character Note), defaults to 4 */
  depthPromptDepth?: number;
  /** World cards: the people of the world (edited by 'npcs' roster steps). */
  npcs?: DraftNpc[];
  /** World cards: the places of the world (edited by 'locations' roster steps). */
  locations?: DraftLocation[];
  completedFieldIds: string[];
  activeStepIndex: number;
  createdAt: string;
  updatedAt: string;
  /**
   * Addon build only: the Mezzanine card id this draft was imported from /
   * last saved to. "Save to Mezzanine" passes it back so later saves update
   * the same card instead of creating a new one.
   */
  mezzanineCardId?: string;
  /**
   * Addon build only: hash of the compiled card as last saved to Mezzanine.
   * Compared against the current compile to show "Saved" / "Unsaved changes".
   */
  mezzanineSavedHash?: string;
}

export interface ApiConfig {
  baseUrl: string;
  apiKey: string;
  rememberKey: boolean;
  selectedModel: string;
  availableModels: string[];
  temperature: number;
  maxTokens: number;
  globalStylePrompt: string;
}

export type AppView = 'studio' | 'presets' | 'characters';

export type AiAssistAction = 'draft' | 'refine' | 'brainstorm' | 'compress';
