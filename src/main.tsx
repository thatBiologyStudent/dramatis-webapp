import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { SiteAnalytics } from './components/SiteAnalytics';
import { IS_ADDON } from './config';
import { getMz, initAddonHost } from './addon/mz';
import { preloadAddonStorage } from './addon/storageBridge';

async function start(): Promise<void> {
  // Addon build: connect to the Mezzanine host and preload addon storage
  // before the first render, so the sync storage helpers see saved data.
  if (IS_ADDON) {
    // Bundle the UI fonts locally: the addon CSP blocks Google Fonts.
    const { installAddonFonts } = await import('./addon/fonts');
    installAddonFonts();
    await initAddonHost();
    const host = getMz();
    if (host) await preloadAddonStorage(host);
  }
  createRoot(document.getElementById('root')!).render(
    <>
      <App />
      {/* No Vercel analytics in the addon build (and its script would be CSP-blocked). */}
      {!IS_ADDON && <SiteAnalytics />}
    </>
  );
}

void start();
