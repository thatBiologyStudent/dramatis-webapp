/**
 * Addon storage bridge.
 *
 * The addon frame is sandboxed with an opaque origin, so localStorage and
 * IndexedDB throw there. Instead every key is preloaded into an in-memory map
 * at startup (before the first render), so the sync safeGet keeps working;
 * writes update the map immediately and persist asynchronously through
 * mz.storage. Values are kept as JSON text — the localStorage shape — which
 * both storage helpers (lib/storage.ts sync, utils/storage.ts async) speak.
 *
 * Limits (Mezzanine addon storage): 5 MB per value, 50 MB total per addon.
 * Big values (drafts with portrait data URLs) are therefore stored one draft
 * per key by App.tsx, not as one blob.
 */
import type { Mezzanine } from './sdk/mezzanine';

const cache = new Map<string, string>();
let host: Mezzanine | null = null;
/** In-flight host writes, so Done can wait for them before the frame unmounts. */
const pendingWrites = new Set<Promise<void>>();

function trackWrite(p: Promise<void>): void {
  pendingWrites.add(p);
  void p.finally(() => {
    pendingWrites.delete(p);
  });
}

/** Preload every key into the map. Call once, before the app renders. */
export async function preloadAddonStorage(mz: Mezzanine): Promise<void> {
  host = mz;
  try {
    const keys = await mz.storage.keys();
    await Promise.all(
      keys.map(async (key) => {
        try {
          const value = await mz.storage.get(key);
          if (value !== null && value !== undefined) {
            cache.set(key, typeof value === 'string' ? value : JSON.stringify(value));
          }
        } catch {
          // one unreadable key must not block the rest
        }
      })
    );
  } catch (err) {
    console.warn('Could not preload addon storage', err);
  }
}

/** Sync read, localStorage shape. */
export function addonGet(key: string): string | null {
  return cache.get(key) ?? null;
}

/** Write-through: the map updates now, the host persists in the background. */
export function addonSet(key: string, value: string): void {
  cache.set(key, value);
  if (!host) return;
  trackWrite(
    host.storage.set(key, value).catch((err: unknown) => {
      console.warn('Addon storage write failed for', key, err);
    })
  );
}

export function addonRemove(key: string): void {
  cache.delete(key);
  if (!host) return;
  trackWrite(
    host.storage.remove(key).catch((err: unknown) => {
      console.warn('Addon storage remove failed for', key, err);
    })
  );
}

/**
 * Wait for all in-flight storage writes (capped at ~3 s). Call before
 * mz.done(): the host unmounts the frame right away, and unwaited writes
 * would be lost.
 */
export async function flushAddonStorage(): Promise<void> {
  const cap = new Promise<void>((resolve) => setTimeout(resolve, 3000));
  const drain = (async () => {
    while (pendingWrites.size > 0) {
      await Promise.allSettled([...pendingWrites]);
    }
  })();
  await Promise.race([drain, cap]);
}
