import { BookOpen, Layers, Settings, Users, type LucideIcon } from 'lucide-react';
import type { AppView } from '../types';
import { cx } from '../ui';
import { useShell } from './ShellContext';

const TABS: { id: AppView; label: string; icon: LucideIcon }[] = [
  { id: 'characters', label: 'Characters', icon: Users },
  { id: 'studio', label: 'Studio', icon: BookOpen },
  { id: 'presets', label: 'Presets', icon: Layers },
];

/** Phone bottom tab bar: Characters · Studio · Presets · Settings.
 *  Part of the flex column (not fixed over content); Settings opens the dialog. */
export function PhoneTabs() {
  const { view, setView, openSettings } = useShell();

  return (
    <nav className="flex h-14 shrink-0 items-stretch border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]">
      {TABS.map((t) => {
        const active = view === t.id;
        return (
          <button
            key={t.id}
            onClick={() => setView(t.id)}
            className={cx('flex flex-1 flex-col items-center justify-center gap-0.5', active ? 'text-accent' : 'text-[#706D64]')}
            aria-current={active ? 'page' : undefined}
          >
            <t.icon size={18} />
            <span className={cx('text-[10.5px]', active ? 'text-[#E5AB52]' : 'text-[#706D64]')}>{t.label}</span>
          </button>
        );
      })}
      <button
        onClick={openSettings}
        className="flex flex-1 flex-col items-center justify-center gap-0.5 text-[#706D64]"
      >
        <Settings size={18} />
        <span className="text-[10.5px] text-[#706D64]">Settings</span>
      </button>
    </nav>
  );
}
