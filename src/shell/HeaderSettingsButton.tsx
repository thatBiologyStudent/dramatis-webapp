import { Settings } from 'lucide-react';

/** Mezzanine centre-header button style. */
export const headerBtn =
  'inline-flex items-center gap-1.5 rounded-lg border border-[#272731] bg-[#16161C] px-2.5 py-1.5 text-xs font-medium text-[#ECEAE4] transition-colors hover:bg-[#21212B]';

/** Settings button for the centre headers: opens the settings dialog over the current view. */
export function HeaderSettingsButton({ onOpen }: { onOpen: () => void }) {
  return (
    <button type="button" onClick={onOpen} className={headerBtn} title="Settings">
      <Settings className="h-3.5 w-3.5 text-[#D99B3E]" /> Settings
    </button>
  );
}
