import { useEffect, useRef, useState } from 'react';
import {
  GraduationCap,
  LogOut,
  Moon,
  Search,
  Sun,
  UserCircle2,
} from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { getRouteTitle } from '../../lib/navigation';
import { ActiveTimerChip } from '../pomodoro/ActiveTimerChip';
import { Button } from '../ui/button';
import { UserAvatar } from '../ui/user-avatar';

interface TopBarProps {
  onOpenCommand: () => void;
}

export function TopBar({ onOpenCommand }: TopBarProps) {
  const { pathname } = useLocation();
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const title = getRouteTitle(pathname);

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEscape);
    return () => {
      window.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEscape);
    };
  }, [menuOpen]);

  return (
    <header className="glass-topbar sticky top-0 z-20">
      <div className="mx-auto flex h-16 max-w-[1200px] items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            to="/dashboard"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-control bg-orbit-gradient text-white shadow-orbit-sm md:hidden"
            aria-label="StudySphere Home"
          >
            <GraduationCap className="h-4 w-4" />
          </Link>
          <p className="truncate font-display text-lg font-bold tracking-tight sm:text-xl">
            {title}
          </p>
        </div>

        <div className="flex items-center gap-2 sm:gap-2.5">
          <ActiveTimerChip />

          {/* Ctrl+K Command Trigger */}
          <button
            type="button"
            onClick={onOpenCommand}
            aria-label="Open command search (Ctrl+K)"
            className="inline-flex h-9 items-center gap-2 rounded-control border border-[var(--glass-border)] bg-[var(--glass-hover-bg)] px-3 text-xs text-foreground/75 transition-colors duration-150 hover:border-primary/40 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:w-52 sm:justify-between dark:text-muted-foreground dark:hover:text-foreground"
          >
            <span className="flex items-center gap-2">
              <Search className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Quick jump...</span>
            </span>
            <kbd className="hidden rounded-sm border bg-muted/80 px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground sm:inline">
              Ctrl K
            </kbd>
          </button>

          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            title={theme === 'dark' ? 'Light mode' : 'Dark mode'}
            className="border-[var(--glass-border)] bg-[var(--glass-hover-bg)]"
          >
            {theme === 'dark' ? (
              <Sun className="h-4 w-4 text-warning" />
            ) : (
              <Moon className="h-4 w-4 text-primary" />
            )}
          </Button>

          {/* Avatar Menu */}
          <div className="relative" ref={menuRef}>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label="Open user menu"
              aria-haspopup="menu"
              aria-expanded={menuOpen}
              className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-control border bg-primary/10 font-display text-xs font-bold text-primary transition-colors hover:bg-primary/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <UserAvatar
                name={user?.name}
                avatarUrl={user?.avatarUrl}
                className="h-9 w-9 rounded-control"
              />
            </button>

            {menuOpen && (
              <div
                role="menu"
                className="glass absolute right-0 z-30 mt-2 w-56 rounded-card p-1.5"
              >
                <div className="border-b px-3 py-2">
                  <p className="truncate text-sm font-semibold">{user?.name}</p>
                  <p className="truncate text-xs text-muted-foreground">{user?.email}</p>
                </div>
                <Link
                  role="menuitem"
                  to="/profile"
                  onClick={() => setMenuOpen(false)}
                  className="mt-1 flex items-center gap-2.5 rounded-control px-3 py-2 text-sm text-foreground hover:bg-muted"
                >
                  <UserCircle2 className="h-4 w-4 text-muted-foreground" />
                  Profile &amp; Targets
                </Link>
                <button
                  role="menuitem"
                  type="button"
                  onClick={() => {
                    setMenuOpen(false);
                    void logout();
                  }}
                  className="flex w-full items-center gap-2.5 rounded-control px-3 py-2 text-left text-sm text-red-700 hover:bg-destructive/10 dark:text-destructive"
                >
                  <LogOut className="h-4 w-4" />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}
