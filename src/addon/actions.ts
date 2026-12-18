/**
 * Addon-build actions that go through the Mezzanine host instead of browser
 * APIs the sandbox blocks (anchor downloads, popups, direct cross-origin
 * fetches). All no-op/throw cleanly on the web build — callers gate on
 * IS_ADDON anyway.
 */
import { getMz } from './mz';
import { flushAddonStorage } from './storageBridge';
import type { CharacterDraft, CreatorPreset } from '../types';
import { compileCharacterCardV2 } from '../utils/tokens';
import { buildPortraitPrompt } from '../utils/alembic';

/** FNV-1a over the compiled card JSON — cheap change detection for the
 *  "Saved" / "Unsaved changes" hint in the studio header. */
export function hashString(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16);
}

/** Hash of the card this draft would compile to right now. */
export function compiledCardHash(character: CharacterDraft, preset: CreatorPreset): string {
  return hashString(JSON.stringify(compileCharacterCardV2(character, preset)));
}

/**
 * "Save to Mezzanine": compile the draft to a card and save it through
 * mz.cards.save. World cards already carry extensions.folirop.card_type
 * 'world' from compileWorldCardV2 — that is how Mezzanine's importer tells
 * them apart. Returns the Mezzanine card id and the hash of the exact card
 * that was sent (for the saved/unsaved hint).
 */
export async function saveDraftToMezzanine(
  character: CharacterDraft,
  preset: CreatorPreset
): Promise<{ id: string; hash: string }> {
  const host = getMz();
  if (!host) throw new Error('The Mezzanine connection is not ready yet.');
  const card = compileCharacterCardV2(character, preset);
  const hash = hashString(JSON.stringify(card));
  // Portraits cross as data URLs; asset paths are meaningless to the host.
  const portrait = character.avatarUrl.startsWith('data:') ? character.avatarUrl : undefined;
  const saved = await host.cards.save({
    card,
    ...(character.mezzanineCardId ? { id: character.mezzanineCardId } : {}),
    ...(portrait ? { portrait } : {}),
  });
  return { id: saved.id, hash };
}

/** Tell Mezzanine the addon is done; the app closes the view (and selects cardId).
 *  Flushes pending storage writes first — the frame unmounts immediately. */
export async function finishAddon(cardId?: string): Promise<void> {
  const host = getMz();
  if (!host) return;
  await flushAddonStorage();
  await host.done(cardId ? { cardId } : undefined);
}

/** Save a text file through the host's save dialog (anchor downloads are blocked). */
export async function saveTextFileViaHost(name: string, text: string): Promise<boolean> {
  const host = getMz();
  if (!host) return false;
  const result = await host.files.save({ name, text });
  return result.saved;
}

/** Save binary content (e.g. a PNG card) through the host's save dialog. */
export async function saveBytesViaHost(
  name: string,
  bytes: Uint8Array,
  mime: string
): Promise<boolean> {
  const host = getMz();
  if (!host) return false;
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  const dataUrl = `data:${mime};base64,${btoa(binary)}`;
  const result = await host.files.save({ name, dataUrl });
  return result.saved;
}

/** Generate a portrait through the user's Mezzanine image connection. */
export async function generatePortraitViaHost(
  character: CharacterDraft,
  preset: CreatorPreset
): Promise<string> {
  const host = getMz();
  if (!host) throw new Error('The Mezzanine connection is not ready yet.');
  const prompt = buildPortraitPrompt(character, preset, '2:3');
  const result = await host.images.generate({ prompt, width: 768, height: 1024 });
  return result.dataUrl;
}

/** Pick a file through the host's dialog (file inputs are unreliable in the sandbox). */
export async function pickFileViaHost(
  accept: string[],
  as: 'text' | 'dataUrl'
): Promise<{ name: string; text?: string; dataUrl?: string } | null> {
  const host = getMz();
  if (!host) return null;
  return host.files.open({ accept, as });
}
