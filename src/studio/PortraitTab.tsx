import { Wand2 } from 'lucide-react';
import type { CharacterDraft } from '../types';
import { AvatarFrame } from '../components/AvatarFrame';
import { cx } from '../ui';
import { IS_ADDON } from '../config';

interface PortraitTabProps {
  character: CharacterDraft;
  onUpdateCharacter: (updater: (prev: CharacterDraft) => CharacterDraft) => void;
  onGenerate: () => void;
  alembicError: string | null;
  alembicHint: boolean;
}

/** Inspector "Portrait" tab: large editable portrait + the generate button. */
export function PortraitTab({
  character,
  onUpdateCharacter,
  onGenerate,
  alembicError,
  alembicHint,
}: PortraitTabProps) {
  return (
    <div className="space-y-4">
      <div className="flex justify-center">
        <AvatarFrame
          src={character.avatarUrl}
          name={character.name}
          size="lg"
          editable
          cropAspects={['original', '2:3', '3:4', '1:1']}
          maxOutput={1024}
          onChangeAvatar={(dataUrl) =>
            onUpdateCharacter((prev) => ({
              ...prev,
              avatarUrl: dataUrl,
              updatedAt: new Date().toISOString(),
            }))
          }
        />
      </div>
      <button
        type="button"
        onClick={onGenerate}
        title={
          alembicError ||
          (IS_ADDON
            ? 'Generate a portrait with your Mezzanine image connection'
            : 'Open Alembic Generative Studio with a portrait request for this character')
        }
        className={cx(
          'inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors',
          alembicError
            ? 'border-crimson/40 text-crimson'
            : 'border-[#2A2A34] bg-[#17171D] text-[#CFCBC0] hover:bg-[#202028] hover:text-[#ECEAE4]'
        )}
      >
        <Wand2 className="h-3.5 w-3.5 text-accent" />
        <span>
          {alembicError ? 'Generation failed' : IS_ADDON ? 'Generate portrait' : 'Generate with Alembic'}
        </span>
      </button>
      {alembicError && <p className="text-[11px] leading-relaxed text-crimson">{alembicError}</p>}
      {!IS_ADDON && alembicHint && (
        <p className="text-[11px] leading-relaxed text-accent2">
          Alembic didn&apos;t answer. It may have been updating: close its window and click again.
        </p>
      )}
    </div>
  );
}
