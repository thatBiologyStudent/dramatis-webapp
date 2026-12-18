/** Optional "back to" link, set at build time (e.g. on thatbio.vercel.app). Hidden when unset. */
export const BACK_URL: string = import.meta.env.VITE_BACK_URL || '';
export const BACK_LABEL: string = import.meta.env.VITE_BACK_LABEL || 'Back';
