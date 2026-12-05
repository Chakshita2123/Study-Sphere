import { useEffect, useState } from 'react';
import { Outlet } from 'react-router-dom';
import { cn } from '../../lib/utils';
import { BottomNav } from './BottomNav';
import { CommandPalette } from './CommandPalette';
import { Sidebar } from './Sidebar';
import { TopBar } from './TopBar';

const SIDEBAR_STORAGE_KEY = 'studysphere_sidebar_collapsed';

export function AppShell() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => {
    try {
      return localStorage.getItem(SIDEBAR_STORAGE_KEY) === 'true';
    } catch {
      return false;
    }
  });
  const [commandOpen, setCommandOpen] = useState(false);

  const toggleSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        localStorage.setItem(SIDEBAR_STORAGE_KEY, String(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setCommandOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  return (
    <div className="relative min-h-screen bg-background text-foreground">
      {/* Ambient gradient glow backdrop for glassmorphism blur */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      >
        <div className="orbit-glow-drift absolute -left-24 -top-24 h-[440px] w-[440px] rounded-full bg-[#14B8A6] opacity-[0.15] blur-[110px] dark:opacity-[0.22]" />
        <div className="orbit-glow-drift-slow absolute -right-28 -top-20 h-[460px] w-[460px] rounded-full bg-[#4F46E5] opacity-[0.14] blur-[120px] dark:opacity-[0.22]" />
        <div className="orbit-glow-drift absolute -bottom-32 left-1/3 h-[420px] w-[420px] rounded-full bg-[#8B5CF6] opacity-[0.12] blur-[120px] dark:opacity-[0.19]" />
      </div>

      <Sidebar collapsed={sidebarCollapsed} onToggleCollapse={toggleSidebar} />

      <div
        className={cn(
          'relative z-10 flex min-h-screen min-w-0 flex-col transition-[margin-left] duration-200 ease-orbit',
          sidebarCollapsed ? 'md:ml-[104px]' : 'md:ml-[284px]',
        )}
      >
        <TopBar onOpenCommand={() => setCommandOpen(true)} />
        <main className="flex-1 px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-6 sm:px-6 lg:px-8 md:pb-10">
          <div className="mx-auto w-full max-w-[1200px]">
            <Outlet />
          </div>
        </main>
      </div>

      <BottomNav />
      <CommandPalette open={commandOpen} onClose={() => setCommandOpen(false)} />
    </div>
  );
}
