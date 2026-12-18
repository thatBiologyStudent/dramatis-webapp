import { useEffect, useState } from 'react';
import { ArrowLeft, Settings, Sparkles } from 'lucide-react';
import { APP_VERSION } from '../changelog';
import { BACK_LABEL, BACK_URL, IS_ADDON } from '../config';
import { safeGet, safeSet } from '../lib/storage';
import { CommunityLinks } from '../components/CommunityLinks';
import { WhatsNewDialog } from './WhatsNew';
import { useShell } from './ShellContext';

const SEEN_KEY = 'whatsNewSeen';

/**
 * Pinned footer shared by the desktop Sidebar (expanded) and the phone Characters pane.
 * Mezzanine footer: What's new row (amber Sparkles, unseen dot, version right-aligned),
 * then the labelled Discord / Report-a-bug row (CommunityLinks variant="footer"),
 * then the optional "back to" link. Phones get a Settings row here (`settingsRow`)
 * since their top bar has none. `rail` renders the icon-only stacked variant for the
 * collapsed desktop sidebar.
 */
export function SidebarFooter({ rail = false, settingsRow = false }: { rail?: boolean; settingsRow?: boolean }) {
  const { openSettings } = useShell();
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);
  // read on every render: any interaction that marks the version seen re-renders soon after
  const seen = safeGet(SEEN_KEY) === APP_VERSION;

  useEffect(() => {
    if (whatsNewOpen) safeSet(SEEN_KEY, APP_VERSION);
  }, [whatsNewOpen]);

  const openWhatsNew = () => {
    safeSet(SEEN_KEY, APP_VERSION);
    setWhatsNewOpen(true);
  };

  if (rail)
    // every slot is 36×36 (h-9 w-9); .btn-ghost already centres its content
    return (
      <div className="flex shrink-0 flex-col items-center gap-1 border-t border-line pt-2">
        <button type="button" title="What's new" aria-label="What's new" onClick={openWhatsNew} className="btn-ghost relative h-9 w-9">
          <Sparkles size={16} className="text-accent2" />
          {!seen && <span className="absolute top-1 right-1 h-1.5 w-1.5 rounded-full bg-accent" title="New since your last visit" />}
        </button>
        <button type="button" title="Settings" aria-label="Settings" onClick={openSettings} className="btn-ghost h-9 w-9">
          <Settings size={16} />
        </button>
        {/* No CommunityLinks in the addon build: they open external windows. */}
        {!IS_ADDON && <CommunityLinks compact vertical buttonClassName="h-9 w-9" />}
        <WhatsNewDialog open={whatsNewOpen} onClose={() => setWhatsNewOpen(false)} />
      </div>
    );

  // Mezzanine footer row style (What's new / phone Settings / back link)
  const rowClass =
    'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-[11px] text-[#9C988D] transition-colors hover:bg-[#15151B] hover:text-[#ECEAE4]';

  return (
    <div className="shrink-0 border-t border-[#23232B] px-2.5 py-1.5">
      <button type="button" className={rowClass} onClick={openWhatsNew}>
        <span className="relative">
          <Sparkles className="h-3.5 w-3.5 text-[#D99B3E]" />
          {!seen && <span className="absolute -top-1 -right-1 h-1.5 w-1.5 rounded-full bg-[#E5AA50]" title="New since your last visit" />}
        </span>
        <span>What&apos;s new</span>
        <span className="ml-auto text-[#706D64] tabular-nums">v{APP_VERSION}</span>
      </button>
      {settingsRow && (
        <button type="button" className={rowClass} onClick={openSettings}>
          <Settings className="h-3.5 w-3.5 text-[#D99B3E]" />
          <span>Settings</span>
        </button>
      )}
      {/* No CommunityLinks / back link in the addon build: Mezzanine provides
          the Back button, and external links would open new windows. */}
      {!IS_ADDON && <CommunityLinks variant="footer" />}
      {!IS_ADDON && BACK_URL && (
        <a href={BACK_URL} className={rowClass} title={`Back to ${BACK_LABEL}`}>
          <ArrowLeft className="h-3.5 w-3.5 text-[#D99B3E]" />
          <span>{BACK_LABEL}</span>
        </a>
      )}
      <WhatsNewDialog open={whatsNewOpen} onClose={() => setWhatsNewOpen(false)} />
    </div>
  );
}
