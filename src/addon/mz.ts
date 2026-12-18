/**
 * The Mezzanine host connection for the addon build. Connects once at startup
 * (before the first render, see main.tsx) and exposes the SDK object to the
 * addon code paths. On the web build every export is a no-op / null.
 */
import { IS_ADDON } from '../config';
import { connect, type Mezzanine } from './sdk/mezzanine';

let instance: Mezzanine | null = null;

/** Connect to the Mezzanine host (or the mock, in a plain browser tab). */
export async function initAddonHost(): Promise<void> {
  if (!IS_ADDON) return;
  instance = await connect();
}

/** The connected host, or null on the web build / before init. */
export function getMz(): Mezzanine | null {
  return instance;
}
