import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Moon,
  Plus,
  Search,
  Sun,
  Wand2,
  type LucideIcon,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useTheme } from '../../context/ThemeContext';
import { NAV_ITEMS } from '../../lib/navigation';
import { cn } from '../../lib/utils';

interface CommandItem {
  id: string;
  group: 'Quick Actions' | 'Pages';
  label: string;
  hint?: string;
  icon: LucideIcon;
  keywords: string;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
}

export function CommandPalette({ open, onClose }: CommandPaletteProps) {
  const navigate = useNavigate();
  const { theme, toggleTheme } = useTheme();
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  const items = useMemo<CommandItem[]>(() => {
    const go = (to: string) => {
      onClose();
      navigate(to);
    };

    const actions: CommandItem[] = [
      {
        id: 'act-plan',
        group: 'Quick Actions',
        label: 'Start Plan My Day',
        hint: 'Hybrid AI scheduler',
        icon: Wand2,
        keywords: 'plan my day schedule ai generate',
        action: () => go('/plan'),
      },
      {
        id: 'act-assignment',
        group: 'Quick Actions',
        label: 'Add Assignment',
        hint: 'New coursework task',
        icon: Plus,
        keywords: 'add new assignment task deadline homework',
        action: () => go('/assignments?new=1'),
      },
      {
        id: 'act-theme',
        group: 'Quick Actions',
        label: theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        hint: 'Orbit theme',
        icon: theme === 'dark' ? Sun : Moon,
        keywords: 'theme dark light mode appearance',
        action: () => {
          toggleTheme();
          onClose();
        },
      },
    ];

    const pages: CommandItem[] = NAV_ITEMS.map((nav) => ({
      id: `nav-${nav.to}`,
      group: 'Pages',
      label: nav.label,
      hint: nav.to,
      icon: nav.icon,
      keywords: `${nav.label} ${nav.shortLabel} ${nav.to}`,
      action: () => go(nav.to),
    }));

    return [...actions, ...pages];
  }, [navigate, onClose, theme, toggleTheme]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q),
    );
  }, [items, query]);

  useEffect(() => {
    if (open) {
      setQuery('');
      setActiveIndex(0);
      window.setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === 'ArrowDown') {
        event.preventDefault();
        setActiveIndex((prev) => (filtered.length === 0 ? 0 : (prev + 1) % filtered.length));
      } else if (event.key === 'ArrowUp') {
        event.preventDefault();
        setActiveIndex((prev) =>
          filtered.length === 0 ? 0 : (prev - 1 + filtered.length) % filtered.length,
        );
      } else if (event.key === 'Enter' && filtered[activeIndex]) {
        event.preventDefault();
        filtered[activeIndex]?.action();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  const groups: Array<'Quick Actions' | 'Pages'> = ['Quick Actions', 'Pages'];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-foreground/35 px-4 pt-[12vh] backdrop-blur-sm dark:bg-black/60"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg overflow-hidden rounded-card border bg-card shadow-orbit-md"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2.5 border-b px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActiveIndex(0);
            }}
            placeholder="Jump to a page, add assignment, or start Plan My Day..."
            aria-label="Search commands and pages"
            className="w-full bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <kbd className="rounded-sm border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2" role="listbox">
          {filtered.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              No matching pages or actions.
            </p>
          ) : (
            groups.map((group) => {
              const groupItems = filtered.filter((i) => i.group === group);
              if (groupItems.length === 0) return null;

              return (
                <div key={group} className="mb-2 last:mb-0">
                  <p className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {group}
                  </p>
                  {groupItems.map((item) => {
                    const flatIdx = filtered.findIndex((f) => f.id === item.id);
                    const isSelected = flatIdx === activeIndex;
                    const Icon = item.icon;

                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onMouseEnter={() => setActiveIndex(flatIdx)}
                        onClick={item.action}
                        className={cn(
                          'flex w-full items-center justify-between gap-3 rounded-control px-3 py-2.5 text-left text-sm transition-colors duration-150',
                          isSelected
                            ? 'bg-primary/10 text-primary'
                            : 'text-foreground hover:bg-muted',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate font-medium">{item.label}</span>
                        </span>
                        <span className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
                          {item.hint && <span className="hidden sm:inline">{item.hint}</span>}
                          <ArrowRight className="h-3.5 w-3.5 opacity-60" />
                        </span>
                      </button>
                    );
                  })}
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
