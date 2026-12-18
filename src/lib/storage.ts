/** localStorage helpers that never throw (private mode, blocked storage). */
import { IS_ADDON } from '../config';
import { addonGet, addonSet } from '../addon/storageBridge';

export function safeGet(key: string): string | null {
  // The addon frame is sandboxed (opaque origin): localStorage throws there.
  // The bridge serves the preloaded in-memory map instead.
  if (IS_ADDON) {
    return addonGet(key);
  }
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function safeSet(key: string, value: string): void {
  if (IS_ADDON) {
    addonSet(key, value);
    return;
  }
  try {
    localStorage.setItem(key, value);
  } catch {
    // ignore
  }
}
