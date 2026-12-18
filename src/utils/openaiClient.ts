import { AiAssistAction, ApiConfig, CharacterDraft, CreatorPreset, PresetField } from '../types';
import { resolveFieldTemplate } from '../data/presets';
import { getEffectivePresetFields, isFieldUntouchedTemplate, isRosterField } from './tokens';
import { IS_ADDON } from '../config';
import { getMz } from '../addon/mz';

/**
 * Addon build: chat through the user's Mezzanine text connection instead of a
 * direct fetch. The addon never sees a URL, key or model — Mezzanine owns the
 * connection. Temperature is clamped to the API's 0–2 range.
 */
export async function addonChat(params: {
  messages: { role: 'system' | 'user' | 'assistant'; content: string }[];
  maxTokens?: number;
  temperature?: number;
  stream?: boolean;
  onDelta?: (delta: string) => void;
  signal?: AbortSignal;
}): Promise<{ text: string; finishReason?: string }> {
  const host = getMz();
  if (!host) throw new Error('The Mezzanine connection is not ready yet.');
  return host.llm.chat({
    messages: params.messages,
    maxTokens: params.maxTokens,
    temperature:
      params.temperature !== undefined ? Math.min(2, Math.max(0, params.temperature)) : undefined,
    stream: params.stream,
    onDelta: params.onDelta,
    signal: params.signal,
    task: 'creation',
  });
}

export interface ProviderPresetOption {
  id: string;
  label: string;
  baseUrl: string;
  requiresKey: boolean;
  note: string;
}

export const PROVIDER_PRESETS: ProviderPresetOption[] = [
  {
    id: 'openrouter',
    label: 'OpenRouter',
    baseUrl: 'https://openrouter.ai/api/v1',
    requiresKey: true,
    note: 'Access Claude, DeepSeek, Llama, Qwen, and Mistral models via one key.',
  },
  {
    id: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    requiresKey: true,
    note: 'Direct OpenAI chat completion endpoints.',
  },
  {
    id: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    requiresKey: true,
    note: 'Direct DeepSeek API with strong narrative prose.',
  },
  {
    id: 'groq',
    label: 'Groq',
    baseUrl: 'https://api.groq.com/openai/v1',
    requiresKey: true,
    note: 'Low-latency hosted open-weight models.',
  },
  {
    id: 'ollama',
    label: 'Ollama (Local)',
    baseUrl: 'http://localhost:11434/v1',
    requiresKey: false,
    note: 'Run locally with OLLAMA_ORIGINS=* enabled for browser access.',
  },
  {
    id: 'lmstudio',
    label: 'LM Studio (Local)',
    baseUrl: 'http://localhost:1234/v1',
    requiresKey: false,
    note: 'Enable "CORS" in LM Studio Local Server settings.',
  },
];

export function normalizeBaseUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    throw new Error('Enter an OpenAI-compatible Base URL first.');
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    throw new Error('Base URL must be a valid http:// or https:// address.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only http:// and https:// endpoints are supported.');
  }
  return trimmed.replace(/\/+$/, '');
}

function buildHeaders(apiKey: string, baseUrl: string): Record<string, string> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  const cleanKey = apiKey.trim();
  if (cleanKey) {
    headers['Authorization'] = `Bearer ${cleanKey}`;
  }
  if (baseUrl.includes('openrouter.ai')) {
    headers['X-Title'] = 'Dramatis RP Studio';
  }
  return headers;
}

export async function fetchCompatibleModels(baseUrl: string, apiKey: string): Promise<string[]> {
  const cleanBase = normalizeBaseUrl(baseUrl);
  const endpoint = `${cleanBase}/models`;

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: buildHeaders(apiKey, cleanBase),
    });
  } catch {
    const isLocal = cleanBase.includes('localhost') || cleanBase.includes('127.0.0.1');
    throw new Error(
      isLocal
        ? 'Could not reach your local server. Make sure it is running and has CORS enabled (e.g., OLLAMA_ORIGINS=* or LM Studio CORS toggle).'
        : 'Network or CORS error reaching this endpoint. Verify the Base URL and that the provider allows browser requests.'
    );
  }

  if (!response.ok) {
    let detail = '';
    try {
      const errJson = await response.json();
      detail = errJson?.error?.message || errJson?.message || '';
    } catch {
      // Ignore parse failures
    }
    throw new Error(
      `Model fetch failed (HTTP ${response.status})${detail ? `: ${detail}` : '. Check your API key and Base URL.'}`
    );
  }

  const payload = await response.json();
  let ids: string[] = [];

  if (Array.isArray(payload?.data)) {
    ids = payload.data
      .map((item: { id?: string; name?: string }) => item?.id || item?.name || '')
      .filter(Boolean);
  } else if (Array.isArray(payload?.models)) {
    ids = payload.models
      .map((item: { id?: string; name?: string }) => item?.id || item?.name || '')
      .filter(Boolean);
  } else if (Array.isArray(payload)) {
    ids = payload
      .map((item: string | { id?: string }) => (typeof item === 'string' ? item : item?.id || ''))
      .filter(Boolean);
  }

  const uniqueSorted = Array.from(new Set(ids)).sort((a, b) => a.localeCompare(b));
  if (uniqueSorted.length === 0) {
    throw new Error('Connected successfully, but the endpoint returned an empty model list. You can still enter a Model ID manually.');
  }
  return uniqueSorted;
}

export async function testCompatibleModel(config: ApiConfig): Promise<string> {
  if (IS_ADDON) {
    // Addon build: the connection is Mezzanine's; just ping it.
    const result = await addonChat({
      messages: [
        { role: 'system', content: 'Reply with two words: Connection ready.' },
        { role: 'user', content: 'Ping' },
      ],
      maxTokens: 24,
      temperature: 0.2,
    });
    return result.text.trim() || 'Model responded successfully.';
  }
  const cleanBase = normalizeBaseUrl(config.baseUrl);
  if (!config.selectedModel.trim()) {
    throw new Error('Select or enter a Model ID before testing.');
  }

  const response = await fetch(`${cleanBase}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(config.apiKey, cleanBase),
    body: JSON.stringify({
      model: config.selectedModel.trim(),
      messages: [
        { role: 'system', content: 'Reply with two words: Connection ready.' },
        { role: 'user', content: 'Ping' },
      ],
      max_tokens: 24,
      temperature: 0.2,
    }),
  });

  if (!response.ok) {
    let detail = '';
    try {
      const errJson = await response.json();
      detail = errJson?.error?.message || errJson?.message || '';
    } catch {
      // ignore
    }
    throw new Error(`HTTP ${response.status}${detail ? `: ${detail}` : ''}`);
  }

  const data = await response.json();
  const reply = data?.choices?.[0]?.message?.content?.trim();
  return reply || 'Model responded successfully.';
}

interface FieldAssistParams {
  config: ApiConfig;
  preset: CreatorPreset;
  field: PresetField;
  character: CharacterDraft;
  userDirection: string;
  actionMode: AiAssistAction;
  onChunk?: (accumulatedText: string) => void;
  /** Called when the answer stopped because it reached the output limit (it is cut off). */
  onTruncated?: (limit: number) => void;
  signal?: AbortSignal;
}

/**
 * Output budget for one step. The setting is a floor: every step gets at least ~3x its token
 * target plus headroom, because thinking models (DeepSeek R1, GLM, Qwen and others) count their
 * hidden reasoning against the same limit, and brainstorms write three options.
 */
export function stepOutputLimit(config: ApiConfig, field: PresetField, actionMode: AiAssistAction): number {
  const target = Math.max(field.tokenTarget || 0, 100);
  const factor = actionMode === 'brainstorm' ? 4 : 3;
  // You only pay for tokens actually generated, so a generous cap costs nothing extra.
  return Math.min(Math.max(config.maxTokens || 0, target * factor + 3000), 16000);
}

const isLengthStop = (reason: unknown) => reason === 'length' || reason === 'max_tokens';

export async function requestFieldAssistance({
  config,
  preset,
  field,
  character,
  userDirection,
  actionMode,
  onChunk,
  onTruncated,
  signal,
}: FieldAssistParams): Promise<string> {
  const outputLimit = stepOutputLimit(config, field, actionMode);
  // Addon build: no base URL or model selection — Mezzanine owns the connection.
  const cleanBase = IS_ADDON ? '' : normalizeBaseUrl(config.baseUrl);
  if (!IS_ADDON && !config.selectedModel.trim()) {
    throw new Error('No model selected. Open API Setup to fetch models and pick one.');
  }

  // Gather ONLY already completed/filled fields (excluding untouched starter templates) as grounding context
  const activeFields = getEffectivePresetFields(preset, Boolean(character.includeExtraStandardFields));
  const priorContextLines = activeFields
    .filter((f) => f.id !== field.id && !isFieldUntouchedTemplate(character.values[f.id], f, character.name))
    .map((f) => `[${f.label}]\n${(character.values[f.id] || '').trim()}`);

  const rawFieldValue = (character.values[field.id] || '').trim();
  const isUntouched = isFieldUntouchedTemplate(rawFieldValue, field, character.name);
  const currentFieldValue = isUntouched ? '' : rawFieldValue;
  const resolvedTemplate = field.initialTemplate
    ? resolveFieldTemplate(field, character.name).trim()
    : '';

  const systemPrompt = [
    'You are an expert roleplay bot character co-writer helping a creator build a character one step at a time.',
    `Active Creator Preset: "${preset.name}" (Output style: ${preset.formatStyle}).`,
    `Current Step Field: "${field.label}" (Stage: ${field.stage}, Input Type: ${field.fieldType}, Target length: ~${field.tokenTarget} tokens).`,
    `Field Directive: ${field.aiSystemDirective}`,
    resolvedTemplate
      ? `Starter Block Structure (preserve these field labels/layout when filling out this step):\n${resolvedTemplate}`
      : '',
    config.globalStylePrompt.trim() ? `Creator Global Style Notes: ${config.globalStylePrompt.trim()}` : '',
    'CRITICAL RULES:',
    '1. Generate content ONLY for this single field. Never jump ahead to write other fields or dump a full character sheet.',
    '2. Output ready-to-paste field text without meta preamble (no "Here is your draft:" or markdown code fences around the entire answer).',
    '3. Preserve {{char}} and {{user}} macros where appropriate for roleplay bot cards.',
  ]
    .filter(Boolean)
    .join('\n');

  const actionInstructionMap: Record<AiAssistAction, string> = {
    draft: `Draft fresh content for the "${field.label}" step.`,
    refine: `Refine, sharpen, and deepen the existing draft for "${field.label}" while keeping the creator's core intent.`,
    brainstorm: `Offer 3 concise, distinct creative angles (numbered 1, 2, 3) for the "${field.label}" step so the creator can choose a direction.`,
    compress: `Tighten the existing draft for "${field.label}" to fit near ~${field.tokenTarget} tokens while preserving every distinct detail and voice beat.`,
  };

  const userPromptParts = [
    `Character Working Title: ${character.name || 'Unnamed Character'}`,
    character.tagline ? `Tagline: ${character.tagline}` : '',
    priorContextLines.length > 0
      ? `Established Character Context (previous steps):\n${priorContextLines.join('\n\n')}`
      : 'No prior steps filled yet—this is an early foundation step.',
    currentFieldValue
      ? `Current text in "${field.label}":\n${currentFieldValue}`
      : resolvedTemplate
      ? `Current "${field.label}" field contains only the unfilled starter structure:\n${resolvedTemplate}`
      : `Current "${field.label}" field is empty.`,
    `Task: ${actionInstructionMap[actionMode]}`,
    userDirection.trim() ? `Creator Direction: ${userDirection.trim()}` : '',
  ].filter(Boolean);

  if (IS_ADDON) {
    // Streaming through Mezzanine: deltas accumulate into the same onChunk
    // (accumulated text) callback the SSE parser used.
    let accumulated = '';
    const result = await addonChat({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPromptParts.join('\n\n') },
      ],
      maxTokens: outputLimit,
      temperature: config.temperature,
      stream: true,
      signal,
      onDelta: (delta) => {
        accumulated += delta;
        if (onChunk) onChunk(accumulated);
      },
    });
    if (isLengthStop(result.finishReason)) onTruncated?.(outputLimit);
    return (accumulated || result.text).trim();
  }

  const response = await fetch(`${cleanBase}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(config.apiKey, cleanBase),
    signal,
    body: JSON.stringify({
      model: config.selectedModel.trim(),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPromptParts.join('\n\n') },
      ],
      temperature: config.temperature,
      max_tokens: outputLimit,
      stream: true,
    }),
  });

  if (!response.ok) {
    let detail = '';
    try {
      const errJson = await response.json();
      detail = errJson?.error?.message || errJson?.message || '';
    } catch {
      // ignore
    }
    throw new Error(`AI request failed (HTTP ${response.status})${detail ? `: ${detail}` : ''}`);
  }

  const contentType = response.headers.get('content-type') || '';

  // Handle standard JSON response if server ignored stream: true
  if (contentType.includes('application/json') || !response.body) {
    const json = await response.json();
    const content = json?.choices?.[0]?.message?.content || '';
    if (onChunk) onChunk(content);
    if (isLengthStop(json?.choices?.[0]?.finish_reason)) onTruncated?.(outputLimit);
    return content;
  }

  // Parse SSE stream cleanly
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let accumulated = '';
  let finishReason: unknown = null;

  while (true) {
    const { value, done } = await reader.read();
    if (!done) buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    // Keep an unfinished line for the next read; at the end of the stream, parse it too.
    buffer = done ? '' : lines.pop() ?? '';

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith('data:')) continue;
      const dataStr = trimmed.slice(5).trim();
      if (dataStr === '[DONE]') continue;
      try {
        const parsed = JSON.parse(dataStr);
        if (parsed?.choices?.[0]?.finish_reason) finishReason = parsed.choices[0].finish_reason;
        const delta = parsed?.choices?.[0]?.delta?.content ?? parsed?.choices?.[0]?.message?.content ?? '';
        if (delta) {
          accumulated += delta;
          if (onChunk) onChunk(accumulated);
        }
      } catch {
        // Skip partial or keepalive chunks
      }
    }
    if (done) break;
  }

  if (isLengthStop(finishReason)) onTruncated?.(outputLimit);
  return accumulated.trim();
}

/* -------------------------------------------------------------------------- */
/* Roster suggestions (world cards: People / Places steps)                     */
/* -------------------------------------------------------------------------- */

export interface RosterSuggestion {
  name: string;
  description: string;
  visual_tags: string;
  keywords: string[];
}

interface RosterSuggestionParams {
  config: ApiConfig;
  preset: CreatorPreset;
  character: CharacterDraft;
  kind: 'npcs' | 'locations';
  signal?: AbortSignal;
}

/**
 * Parse the model's reply into roster suggestions, robustly: strip code fences,
 * take the first `[`…last `]`, drop entries without a name or whose name already exists.
 */
export function parseRosterSuggestions(
  content: string,
  existingNames: string[]
): RosterSuggestion[] {
  let text = content.trim();
  text = text.replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  const start = text.indexOf('[');
  const end = text.lastIndexOf(']');
  if (start === -1 || end <= start) {
    throw new Error('The model did not return a JSON array. Try again.');
  }
  let arr: unknown;
  try {
    arr = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error("Could not parse the model's JSON array. Try again.");
  }
  if (!Array.isArray(arr)) {
    throw new Error("The model's reply was not a JSON array. Try again.");
  }
  const existing = new Set(existingNames.map((n) => n.toLowerCase()));
  const out: RosterSuggestion[] = [];
  for (const item of arr) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const name = typeof rec.name === 'string' ? rec.name.trim() : '';
    if (!name || existing.has(name.toLowerCase())) continue;
    const desc = rec.short_description ?? rec.description;
    out.push({
      name,
      description: typeof desc === 'string' ? desc.trim() : '',
      visual_tags: typeof rec.visual_tags === 'string' ? rec.visual_tags.trim() : '',
      keywords: Array.isArray(rec.keywords)
        ? rec.keywords.filter((k): k is string => typeof k === 'string')
        : [],
    });
    existing.add(name.toLowerCase());
  }
  return out;
}

/**
 * Ask the model for 3 new roster entries (people or places) for the world so far.
 * Sends the filled text steps plus existing roster names (so it doesn't repeat them)
 * and asks for a JSON array only. Non-streaming: JSON output parses more reliably
 * from a complete reply. Uses the same temperature / max-token settings as the
 * step co-writer (config.temperature, config.maxTokens with the stepOutputLimit floor).
 */
export async function requestRosterSuggestions({
  config,
  preset,
  character,
  kind,
  signal,
}: RosterSuggestionParams): Promise<RosterSuggestion[]> {
  // Addon build: no base URL or model selection — Mezzanine owns the connection.
  const cleanBase = IS_ADDON ? '' : normalizeBaseUrl(config.baseUrl);
  if (!IS_ADDON && !config.selectedModel.trim()) {
    throw new Error('No model selected. Open Settings to fetch models and pick one.');
  }

  const isPeople = kind === 'npcs';
  const activeFields = getEffectivePresetFields(preset, Boolean(character.includeExtraStandardFields));
  const contextLines = activeFields
    .filter((f) => !isRosterField(f) && !isFieldUntouchedTemplate(character.values[f.id], f, character.name))
    .map((f) => `[${f.label}]\n${(character.values[f.id] || '').trim()}`);
  const existingNames = (isPeople ? character.npcs ?? [] : character.locations ?? [])
    .map((e) => e.name.trim())
    .filter(Boolean);

  const systemPrompt = [
    'You are an expert roleplay world-building co-writer helping a creator build a world card one step at a time.',
    `Active Creator Preset: "${preset.name}".`,
    config.globalStylePrompt.trim() ? `Creator Global Style Notes: ${config.globalStylePrompt.trim()}` : '',
    'CRITICAL RULES:',
    '1. Reply with a JSON array only — no markdown code fences, no preamble, no commentary.',
    isPeople
      ? '2. Each array item is an object with exactly these keys: "name" (string), "short_description" (string, 2-4 sentences: role, what they want, and a secret or hook), "visual_tags" (string, comma-separated visual tags for an image prompt), "keywords" (array of strings, trigger words besides the name).'
      : '2. Each array item is an object with exactly these keys: "name" (string), "description" (string, 2-4 sentences: what it is, what happens there, and a hook), "visual_tags" (string, comma-separated visual tags for an image prompt), "keywords" (array of strings, trigger words besides the name).',
    '3. Ground every suggestion in the established world context. Do not repeat names that already exist.',
  ]
    .filter(Boolean)
    .join('\n');

  const userPrompt = [
    `World Working Title: ${character.name || 'Unnamed World'}`,
    character.tagline ? `Tagline: ${character.tagline}` : '',
    contextLines.length > 0
      ? `Established World Context (filled steps):\n${contextLines.join('\n\n')}`
      : 'No world steps filled yet.',
    existingNames.length > 0
      ? `Already existing ${isPeople ? 'people' : 'places'} (do not repeat): ${existingNames.join(', ')}`
      : '',
    `Task: Suggest 3 new ${isPeople ? 'people the narrator plays' : 'places where scenes happen'} for this world, as a JSON array only.`,
  ]
    .filter(Boolean)
    .join('\n\n');

  if (IS_ADDON) {
    const result = await addonChat({
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      maxTokens: Math.min(Math.max(config.maxTokens || 0, 3000), 16000),
      temperature: config.temperature,
      signal,
    });
    return parseRosterSuggestions(result.text, existingNames);
  }

  const response = await fetch(`${cleanBase}/chat/completions`, {
    method: 'POST',
    headers: buildHeaders(config.apiKey, cleanBase),
    signal,
    body: JSON.stringify({
      model: config.selectedModel.trim(),
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
      temperature: config.temperature,
      max_tokens: Math.min(Math.max(config.maxTokens || 0, 3000), 16000),
      stream: false,
    }),
  });

  if (!response.ok) {
    let detail = '';
    try {
      const errJson = await response.json();
      detail = errJson?.error?.message || errJson?.message || '';
    } catch {
      // ignore
    }
    throw new Error(`AI request failed (HTTP ${response.status})${detail ? `: ${detail}` : ''}`);
  }

  const data = await response.json();
  const content: string = data?.choices?.[0]?.message?.content || '';
  return parseRosterSuggestions(content, existingNames);
}
