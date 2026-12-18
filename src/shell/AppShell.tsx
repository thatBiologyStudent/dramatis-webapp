import { useCallback, useEffect, useState, type ReactNode } from 'react';
import { safeGet, safeSet } from '../lib/storage';
import { Sidebar } from './Sidebar';

/**
 * Desktop app shell: characters sidebar | centre. Full height, no page scroll.
 * Phones don't use this shell (see App.tsx).
 */
export function AppShell({ centre }: { centre: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => safeGet('sidebarCollapsed') === '1');

  const toggleSidebar = useCallback(() => {
    setCollapsed((c) => {
      safeSet('sidebarCollapsed', c ? '0' : '1');
      return !c;
    });
  }, []);

  // Ctrl+B / Cmd+B toggles the sidebar (ignored while typing in a field)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== 'b') return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      e.preventDefault();
      toggleSidebar();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleSidebar]);

  return (
    <div className="flex min-h-0 flex-1 overflow-hidden">
      <Sidebar collapsed={collapsed} onToggle={toggleSidebar} />
      <div className="flex min-w-0 flex-1 flex-col">{centre}</div>
    </div>
  );
}
