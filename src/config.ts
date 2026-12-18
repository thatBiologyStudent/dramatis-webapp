/** Optional "back to" link, set at build time (e.g. on thatbio.vercel.app). Hidden when unset. */
export const BACK_URL: string = import.meta.env.VITE_BACK_URL || '';
export const BACK_LABEL: string = import.meta.env.VITE_BACK_LABEL || 'Back';

/**
 * True in the Mezzanine addon build (npm run build:addon / dev:addon, mode "addon").
 * Everything addon-specific sits behind this flag; the web build never sees it.
 */
export const IS_ADDON: boolean = import.meta.env.VITE_MEZZANINE_ADDON === '1';
