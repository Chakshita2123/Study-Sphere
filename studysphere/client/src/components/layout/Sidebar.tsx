import { GraduationCap, LogOut, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NAV_ITEMS, type NavItem } from '../../lib/navigation';
import { cn } from '../../lib/utils';

interface SidebarProps {
  collapsed: boolean;
  onToggleCollapse: () => void;
}

function NavSection({
  title,
  items,
  collapsed,
}: {
  title: string;
  items: NavItem[];
  collapsed: boolean;
}) {
  return (
    <div className="space-y-1">
      {!collapsed && (
        <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
          {title}
        </p>
      )}
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            title={collapsed ? item.label : undefined}
            aria-label={collapsed ? item.label : undefined}
            className={({ isActive }) =>
              cn(
                'group flex items-center rounded-control py-2.5 text-sm font-medium transition-all duration-150 ease-orbit',
                collapsed ? 'justify-center px-2' : 'justify-between px-3',
                isActive
                  ? 'bg-primary text-primary-foreground shadow-orbit-sm'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )
            }
          >
            {({ isActive }) => (
              <>
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{item.label}</span>}
                </span>
                {!collapsed && item.highlight && !isActive && (
                  <span className="rounded-full bg-orbit-gradient px-2 py-0.5 text-[10px] font-semibold text-white">
                    AI
                  </span>
                )}
              </>
            )}
          </NavLink>
        );
      })}
    </div>
  );
}

export function Sidebar({ collapsed, onToggleCollapse }: SidebarProps) {
  const { user, logout } = useAuth();
  const initials = (user?.name ?? 'S')
    .split(' ')
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const coreItems = NAV_ITEMS.filter((i) => i.section === 'core');
  const insightItems = NAV_ITEMS.filter((i) => i.section === 'insights');
  const accountItems = NAV_ITEMS.filter((i) => i.section === 'account');

  return (
    <aside
      className={cn(
        'hidden shrink-0 flex-col border-r bg-card transition-[width] duration-200 ease-orbit md:flex',
        collapsed ? 'w-[76px]' : 'w-64',
      )}
    >
      <div
        className={cn(
          'flex h-16 items-center border-b',
          collapsed ? 'justify-center px-2' : 'justify-between px-4',
        )}
      >
        <div className="flex items-center gap-3 overflow-hidden">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-orbit-gradient text-white shadow-orbit-sm">
            <GraduationCap className="h-5 w-5" />
          </div>
          {!collapsed && (
            <div className="min-w-0">
              <p className="truncate font-display text-base font-bold tracking-tight">
                StudySphere
              </p>
              <p className="truncate text-[11px] text-muted-foreground">Orbit Workspace</p>
            </div>
          )}
        </div>

        {!collapsed && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Collapse sidebar"
            title="Collapse sidebar"
            className="rounded-sm p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        )}
      </div>

      {collapsed && (
        <div className="flex justify-center border-b py-2">
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label="Expand sidebar"
            title="Expand sidebar"
            className="rounded-sm p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <PanelLeftOpen className="h-4 w-4" />
          </button>
        </div>
      )}

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5" aria-label="Primary navigation">
        <NavSection title="Academics" items={coreItems} collapsed={collapsed} />
        <NavSection title="Insights & AI" items={insightItems} collapsed={collapsed} />
        <NavSection title="Settings" items={accountItems} collapsed={collapsed} />
      </nav>

      <div className="border-t p-3">
        <div
          className={cn(
            'flex items-center rounded-card bg-muted/70 p-2.5',
            collapsed ? 'flex-col gap-2' : 'gap-3',
          )}
        >
          <div
            title={user?.name}
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary/15 font-display text-xs font-bold text-primary"
          >
            {initials}
          </div>
          {!collapsed ? (
            <>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{user?.name}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {user?.semester || user?.college || user?.email}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void logout()}
                title="Sign out"
                aria-label="Sign out"
                className="rounded-sm p-1.5 text-muted-foreground transition-colors hover:bg-card hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => void logout()}
              title="Sign out"
              aria-label="Sign out"
              className="rounded-sm p-1.5 text-muted-foreground transition-colors hover:bg-card hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              <LogOut className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    </aside>
  );
}
