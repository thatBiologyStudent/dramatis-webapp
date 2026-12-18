import type { ReactNode } from 'react';
import { PanelRightClose, PanelRightOpen } from 'lucide-react';
import { Tabs } from '../ui';
import type { StudioInspectorTab } from './types';

interface StudioInspectorProps {
  tab: StudioInspectorTab;
  onTabChange: (tab: StudioInspectorTab) => void;
  collapsed: boolean;
  onToggle: () => void;
  coWriter: ReactNode;
  card: ReactNode;
  portrait: ReactNode;
}

/** Desktop right inspector (Mezzanine style): 328px, #101014, 57px track-tab header
 *  (kit Tabs variant="track"), collapsible to a slim rail (state persisted by the caller
 *  as 'inspectorCollapsed'). */
export function StudioInspector({
  tab,
  onTabChange,
  collapsed,
  onToggle,
  coWriter,
  card,
  portrait,
}: StudioInspectorProps) {
  if (collapsed) {
    return (
      <div className="flex w-10 shrink-0 flex-col items-center border-l border-[#23232B] bg-[#101014] py-2">
        <button
          type="button"
          title="Expand inspector"
          aria-label="Expand inspector"
          onClick={onToggle}
          className="rounded-lg p-1.5 text-[#9C988D] transition-colors hover:bg-white/5 hover:text-[#ECEAE4]"
        >
          <PanelRightOpen className="h-4 w-4" />
        </button>
      </div>
    );
  }

  return (
    <aside className="flex w-[328px] shrink-0 flex-col border-l border-[#23232B] bg-[#101014]">
      <div className="flex h-[57px] shrink-0 items-center gap-2 border-b border-[#23232B] px-3">
        <Tabs
          variant="track"
          value={tab}
          onChange={onTabChange}
          options={[
            { value: 'cowriter', label: 'Co-writer' },
            { value: 'card', label: 'Card' },
            { value: 'portrait', label: 'Portrait' },
          ]}
        />
        <button
          type="button"
          title="Collapse inspector"
          aria-label="Collapse inspector"
          onClick={onToggle}
          className="shrink-0 rounded-lg p-1.5 text-[#9C988D] transition-colors hover:bg-white/5 hover:text-[#ECEAE4]"
        >
          <PanelRightClose className="h-4 w-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-3">
        {tab === 'cowriter' && coWriter}
        {tab === 'card' && card}
        {tab === 'portrait' && portrait}
      </div>
    </aside>
  );
}
