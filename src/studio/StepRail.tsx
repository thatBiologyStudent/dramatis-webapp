import React from 'react';
import { Check, FileCode2 } from 'lucide-react';
import type { CharacterDraft, CreatorPreset, PresetField } from '../types';
import { estimateTokens, isFieldFilled, isRosterField, rosterTokens } from '../utils/tokens';
import { cx } from '../ui';

interface StepRailProps {
  activeFields: PresetField[];
  character: CharacterDraft;
  preset: CreatorPreset;
  clampedIndex: number;
  totalSteps: number;
  completedCount: number;
  totalTokens: number;
  missingStandardFields: PresetField[];
  includeExtraStandard: boolean;
  onSelectStep: (index: number) => void;
  onToggleExtraStandard: () => void;
}

/** Desktop step list column (Mezzanine look): 232px, #0D0D10, scrollable step rows with
 *  number/title/done state, amber active row, Review & Export row, and the
 *  missing-standard-structures toggle pinned at the bottom. */
export function StepRail({
  activeFields,
  character,
  preset,
  clampedIndex,
  totalSteps,
  completedCount,
  totalTokens,
  missingStandardFields,
  includeExtraStandard,
  onSelectStep,
  onToggleExtraStandard,
}: StepRailProps) {
  const isReviewStep = clampedIndex === totalSteps;

  return (
    <aside className="flex w-[232px] shrink-0 flex-col border-r border-[#212129] bg-[#0D0D10]">
      <div className="min-h-0 flex-1 overflow-y-auto p-2.5">
        <div className="px-1.5 pb-2">
          <div className="mb-1.5 flex items-center justify-between text-[11px]">
            <span className="font-medium text-[#9C988D]">Steps</span>
            <span className="font-mono tabular-nums text-[#706D64]">
              {completedCount}/{totalSteps}
            </span>
          </div>
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-zinc-800">
            <div
              className="h-full bg-accent transition-all duration-200"
              style={{ width: `${totalSteps > 0 ? Math.round((completedCount / totalSteps) * 100) : 0}%` }}
            />
          </div>
        </div>

        <nav aria-label="Character creation steps" className="space-y-0.5">
          {activeFields.map((field, idx) => {
            const value = character.values[field.id] || '';
            const hasContent = isFieldFilled(character, field);
            const fieldTokens = hasContent
              ? isRosterField(field)
                ? rosterTokens(character, field)
                : estimateTokens(value)
              : 0;
            const isDone = character.completedFieldIds.includes(field.id) || hasContent;
            const isActive = clampedIndex === idx;
            const isFirstExtra = field.isStandardExtra && idx === preset.fields.length;

            return (
              <React.Fragment key={field.id}>
                {isFirstExtra && (
                  <div className="mt-2 border-t border-line px-2 pt-2.5 pb-1 text-[11px] font-medium text-[#706D64]">
                    Extra standard structures
                  </div>
                )}
                <button
                  type="button"
                  onClick={() => onSelectStep(idx)}
                  className={cx(
                    'group flex w-full items-start justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors',
                    isActive ? 'bg-[#1F1A12] shadow-[inset_2px_0_0_#D99B3E]' : 'hover:bg-panel2'
                  )}
                >
                  <div className="flex min-w-0 items-start gap-2">
                    <span
                      className={cx(
                        'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md font-mono text-[11px] tabular-nums',
                        isActive
                          ? 'bg-accent text-[#1A1208]'
                          : isDone
                            ? 'bg-accent/15 text-accent2'
                            : 'bg-zinc-800 text-zinc-500'
                      )}
                    >
                      {isDone && !isActive ? <Check className="h-3 w-3" /> : String(idx + 1).padStart(2, '0')}
                    </span>
                    <div className="min-w-0">
                      <p
                        className={cx(
                          'truncate text-[13px] font-medium leading-snug',
                          isActive ? 'text-[#F6E8CC]' : 'text-[#CFCBC0]'
                        )}
                      >
                        {field.label}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-[#706D64]">
                        {field.isStandardExtra ? `${field.stage} · Extra` : field.stage}
                      </p>
                    </div>
                  </div>
                  <span className="shrink-0 pt-0.5 font-mono text-[11px] tabular-nums text-[#706D64]">
                    {fieldTokens > 0 ? `${fieldTokens}t` : '—'}
                  </span>
                </button>
              </React.Fragment>
            );
          })}

          <div className="mt-2 border-t border-line pt-2">
            <button
              type="button"
              onClick={() => onSelectStep(totalSteps)}
              className={cx(
                'flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-left transition-colors',
                isReviewStep ? 'bg-[#1F1A12] shadow-[inset_2px_0_0_#D99B3E]' : 'hover:bg-panel2'
              )}
            >
              <div className="flex min-w-0 items-center gap-2">
                <FileCode2 className="h-4 w-4 shrink-0 text-accent" />
                <span
                  className={cx(
                    'truncate text-[13px] font-medium',
                    isReviewStep ? 'text-[#F6E8CC]' : 'text-[#CFCBC0]'
                  )}
                >
                  Review &amp; Export
                </span>
              </div>
              <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#706D64]">{totalTokens}t</span>
            </button>
          </div>
        </nav>
      </div>

      {/* Toggle for missing standard structures not in the active creator preset */}
      {missingStandardFields.length > 0 && (
        <div className="shrink-0 border-t border-line p-2.5">
          <button
            type="button"
            role="switch"
            aria-checked={includeExtraStandard}
            onClick={onToggleExtraStandard}
            className="w-full rounded-lg border border-line bg-panel2 px-3 py-2 text-left transition-colors hover:border-accent/50"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-medium text-[#CFCBC0]">Extra standard fields</span>
              <span
                className={cx(
                  'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors',
                  includeExtraStandard ? 'bg-accent' : 'bg-zinc-700'
                )}
              >
                <span
                  className={cx(
                    'inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform',
                    includeExtraStandard ? 'translate-x-4.5' : 'translate-x-1'
                  )}
                />
              </span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-[#706D64]">
              {includeExtraStandard
                ? `Showing ${missingStandardFields.length} extra card fields not in this preset.`
                : `Add ${missingStandardFields.slice(0, 3).map((f) => f.label).join(', ')}${
                    missingStandardFields.length > 3 ? ` +${missingStandardFields.length - 3} more` : ''
                  }.`}
            </p>
          </button>
        </div>
      )}
    </aside>
  );
}
