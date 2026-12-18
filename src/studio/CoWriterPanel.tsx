import { Send, SlidersHorizontal, Sparkles, Square } from 'lucide-react';
import { IS_ADDON } from '../config';
import type { AiAssistAction, ApiConfig, PresetField } from '../types';
import { estimateTokens, isRosterField } from '../utils/tokens';
import { Button } from '../ui';

interface CoWriterPanelProps {
  /** Undefined on the Review & Export step — the panel then shows a hint. */
  currentField: PresetField | undefined;
  apiConfig: ApiConfig;
  aiDirection: string;
  onDirectionChange: (value: string) => void;
  aiOutput: string;
  aiError: string | null;
  aiLoading: boolean;
  onAssist: (action: AiAssistAction) => void;
  onAbort: () => void;
  /** Opens the Settings dialog (API connection lives there now). */
  onOpenApiSetup: () => void;
  currentValue: string;
  isCurrentUntouched: boolean;
  onUpdateValue: (next: string) => void;
  onClearOutput: () => void;
  onCopy: (text: string, id: string) => void;
  copiedId: string | null;
  /** Roster steps (People / Places): ask the AI for 3 new entries. */
  onSuggestRoster?: () => void;
  rosterSuggestLoading?: boolean;
  rosterSuggestError?: string | null;
  rosterSuggestNote?: string | null;
}

/** Per-step AI co-writer panel (strictly scoped to the current step). Rendered in the
 *  desktop inspector's "Co-writer" tab and the phone "Co-writer" pane. */
export function CoWriterPanel({
  currentField,
  apiConfig,
  aiDirection,
  onDirectionChange,
  aiOutput,
  aiError,
  aiLoading,
  onAssist,
  onAbort,
  onOpenApiSetup,
  currentValue,
  isCurrentUntouched,
  onUpdateValue,
  onClearOutput,
  onCopy,
  copiedId,
  onSuggestRoster,
  rosterSuggestLoading = false,
  rosterSuggestError = null,
  rosterSuggestNote = null,
}: CoWriterPanelProps) {
  // Addon build: the text connection is Mezzanine's, so treat it as always present.
  const hasModel = IS_ADDON || !!apiConfig.selectedModel;
  const modelName = IS_ADDON ? 'your Mezzanine text connection' : apiConfig.selectedModel;
  if (!currentField) {
    return <p className="text-xs text-muted">Select a step to co-write it with the AI.</p>;
  }
  if (isRosterField(currentField)) {
    const isPeople = currentField.fieldType === 'npcs';
    const noun = isPeople ? 'people' : 'places';
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
              AI suggestions for &ldquo;{currentField.label}&rdquo;
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
              {hasModel
                ? `Using ${modelName} · Grounded in the world steps filled so far`
                : 'No OpenAI-compatible model selected yet'}
            </p>
          </div>
          {!IS_ADDON && (
            <button
              type="button"
              onClick={onOpenApiSetup}
              className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-blue-500 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-blue-400"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>{apiConfig.selectedModel ? 'Change Model' : 'Connect API'}</span>
            </button>
          )}
        </div>

        {!hasModel ? (
          <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-[#1C1C22] sm:flex-row sm:items-center">
            <p className="text-sm text-zinc-600 dark:text-zinc-300">
              Connect OpenRouter, OpenAI, DeepSeek, Ollama, or any OpenAI-compatible server and fetch
              models to suggest {noun} for this world.
            </p>
            <button
              type="button"
              onClick={onOpenApiSetup}
              className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-medium whitespace-nowrap text-[#1A1208] transition-colors hover:bg-blue-700"
            >
              Open Settings
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="primary"
                size="sm"
                icon={<Sparkles size={13} />}
                loading={rosterSuggestLoading}
                disabled={rosterSuggestLoading}
                onClick={onSuggestRoster}
              >
                {rosterSuggestLoading ? 'Suggesting…' : `Suggest 3 ${noun}`}
              </Button>
              {rosterSuggestLoading && (
                <Button variant="ghost" size="sm" icon={<Square size={12} />} muteIcon onClick={onAbort}>
                  Stop
                </Button>
              )}
            </div>
            <p className="text-xs leading-relaxed text-zinc-500 dark:text-zinc-400">
              Suggestions are appended to the roster in the step — review and edit them there.
              Existing names are sent along so the model doesn&rsquo;t repeat them.
            </p>
            {rosterSuggestError && (
              <div
                role="alert"
                className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300"
              >
                {rosterSuggestError}
              </div>
            )}
            {rosterSuggestNote && (
              <p className="text-xs text-[#6BC28B]">{rosterSuggestNote}</p>
            )}
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-zinc-900 dark:text-zinc-100">
            AI Co-Writer for &ldquo;{currentField.label}&rdquo;
          </h2>
          <p className="mt-0.5 text-xs text-zinc-500 dark:text-zinc-400">
            {hasModel
              ? `Using ${modelName} · Scoped strictly to this step using prior completed steps as context`
              : 'No OpenAI-compatible model selected yet'}
          </p>
        </div>
        {!IS_ADDON && (
          <button
            type="button"
            onClick={onOpenApiSetup}
            className="inline-flex min-h-[36px] cursor-pointer items-center gap-1.5 rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-blue-500 hover:text-blue-600 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-blue-400"
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>{apiConfig.selectedModel ? 'Change Model' : 'Connect API'}</span>
          </button>
        )}
      </div>

      {!hasModel ? (
        <div className="flex flex-col justify-between gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-4 dark:border-zinc-800 dark:bg-[#1C1C22] sm:flex-row sm:items-center">
          <p className="text-sm text-zinc-600 dark:text-zinc-300">
            Connect OpenRouter, OpenAI, DeepSeek, Ollama, or any OpenAI-compatible server and fetch models to
            co-write step by step.
          </p>
          <button
            type="button"
            onClick={onOpenApiSetup}
            className="inline-flex min-h-[40px] shrink-0 cursor-pointer items-center justify-center rounded-xl bg-blue-600 px-4 py-2 text-xs font-medium whitespace-nowrap text-[#1A1208] transition-colors hover:bg-blue-700"
          >
            Open Settings
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <input
              type="text"
              value={aiDirection}
              onChange={(e) => onDirectionChange(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !aiLoading) {
                  e.preventDefault();
                  onAssist(isCurrentUntouched ? 'draft' : 'refine');
                }
              }}
              placeholder="Optional direction for this step (e.g., 'Make her guarded and observant, with dry humor')..."
              className="min-h-[44px] flex-1 rounded-xl border border-zinc-200 bg-white px-4 py-2.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-blue-500 focus:outline-none dark:border-zinc-800 dark:bg-[#101014] dark:text-zinc-100 dark:placeholder:text-zinc-600"
            />
            {aiLoading ? (
              <button
                type="button"
                onClick={onAbort}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-red-600 px-4 py-2 text-sm font-medium whitespace-nowrap text-white transition-colors hover:bg-red-700"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
                <span>Stop</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onAssist('draft')}
                className="inline-flex min-h-[44px] shrink-0 cursor-pointer items-center justify-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium whitespace-nowrap text-[#1A1208] transition-colors hover:bg-blue-700"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Draft Step</span>
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={aiLoading || isCurrentUntouched}
              onClick={() => onAssist('refine')}
              className="min-h-[36px] cursor-pointer rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-blue-500 hover:text-blue-600 disabled:pointer-events-none disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-blue-400"
            >
              Refine current text
            </button>
            <button
              type="button"
              disabled={aiLoading}
              onClick={() => onAssist('brainstorm')}
              className="min-h-[36px] cursor-pointer rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-blue-500 hover:text-blue-600 disabled:pointer-events-none disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-blue-400"
            >
              Brainstorm 3 angles
            </button>
            <button
              type="button"
              disabled={aiLoading || isCurrentUntouched}
              onClick={() => onAssist('compress')}
              className="min-h-[36px] cursor-pointer rounded-lg border border-zinc-200 px-3 py-1.5 text-xs font-medium text-zinc-700 transition-colors hover:border-blue-500 hover:text-blue-600 disabled:pointer-events-none disabled:opacity-40 dark:border-zinc-800 dark:text-zinc-300 dark:hover:text-blue-400"
            >
              Trim to ~{currentField.tokenTarget}t
            </button>
          </div>

          {aiError && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/70 dark:bg-red-950/40 dark:text-red-300"
            >
              {aiError}
            </div>
          )}

          {(aiOutput || aiLoading) && (
            <div className="space-y-3 rounded-xl border border-blue-200 bg-blue-50/40 p-4 dark:border-blue-900/70 dark:bg-blue-950/20">
              <div className="flex items-center justify-between gap-2 text-xs text-zinc-600 dark:text-zinc-400">
                <span className="font-medium text-blue-700 dark:text-blue-300">
                  {aiLoading ? 'Streaming suggestion for this step...' : 'AI Suggestion'}
                </span>
                <span className="font-mono tabular-nums">~{estimateTokens(aiOutput)} tokens</span>
              </div>
              <div className="text-sm leading-relaxed whitespace-pre-wrap text-zinc-800 dark:text-zinc-100">
                {aiOutput || 'Waiting for model response...'}
              </div>
              {!aiLoading && aiOutput && (
                <div className="flex flex-wrap items-center gap-2 border-t border-blue-200/70 pt-2 dark:border-blue-900/50">
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateValue(aiOutput);
                      onClearOutput();
                    }}
                    className="min-h-[36px] cursor-pointer rounded-lg bg-blue-600 px-3.5 py-1.5 text-xs font-medium text-[#1A1208] transition-colors hover:bg-blue-700"
                  >
                    Replace field
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const separator = currentValue.trim() ? '\n\n' : '';
                      onUpdateValue(currentValue.trim() + separator + aiOutput);
                      onClearOutput();
                    }}
                    className="min-h-[36px] cursor-pointer rounded-lg border border-zinc-300 bg-white px-3.5 py-1.5 text-xs font-medium text-zinc-800 transition-colors hover:border-blue-500 dark:border-zinc-700 dark:bg-[#16161B] dark:text-zinc-200"
                  >
                    Append
                  </button>
                  <button
                    type="button"
                    onClick={() => onCopy(aiOutput, 'ai-suggestion')}
                    className="min-h-[36px] cursor-pointer rounded-lg border border-zinc-300 bg-white px-3 py-1.5 text-xs font-medium text-zinc-700 dark:border-zinc-700 dark:bg-[#16161B] dark:text-zinc-300"
                  >
                    {copiedId === 'ai-suggestion' ? 'Copied' : 'Copy'}
                  </button>
                  <button
                    type="button"
                    onClick={onClearOutput}
                    className="min-h-[36px] cursor-pointer rounded-lg px-3 py-1.5 text-xs text-zinc-500 hover:text-zinc-800 dark:hover:text-zinc-200"
                  >
                    Discard
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
