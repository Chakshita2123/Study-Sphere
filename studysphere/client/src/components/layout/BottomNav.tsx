import { useEffect, useState } from 'react';
import {
  BookCheck,
  CheckSquare,
  LayoutDashboard,
  LogOut,
  MoreHorizontal,
  Wand2,
  X,
} from 'lucide-react';
import { Link, NavLink } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { NAV_ITEMS } from '../../lib/navigation';
import { cn } from '../../lib/utils';

const PRIMARY_ROUTES = ['/dashboard', '/attendance', '/assignments'];

export function BottomNav() {
  const [moreOpen, setMoreOpen] = useState(false);
  const { logout } = useAuth();

  useEffect(() => {
    if (!moreOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMoreOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [moreOpen]);

  const secondaryItems = NAV_ITEMS.filter(
    (item) => !PRIMARY_ROUTES.includes(item.to) && item.to !== '/plan',
  );

  return (
    <>
      {moreOpen && (
        <div
          className="fixed inset-0 z-40 bg-foreground/35 backdrop-blur-sm md:hidden dark:bg-black/60"
          onClick={() => setMoreOpen(false)}
        >
          <div
            className="fixed inset-x-0 bottom-16 z-50 rounded-t-card border-t bg-card p-4 shadow-orbit-md"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between">
              <p className="font-display text-sm font-semibold">More Modules</p>
              <button
                type="button"
                onClick={() => setMoreOpen(false)}
                className="rounded-sm p-1 text-muted-foreground hover:bg-muted"
                aria-label="Close menu"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2">
              {secondaryItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMoreOpen(false)}
                    className={({ isActive }) =>
                      cn(
                        'flex items-center gap-2.5 rounded-control border px-3 py-2.5 text-sm font-medium',
                        isActive
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'bg-background text-foreground',
                      )
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </NavLink>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setMoreOpen(false);
                  void logout();
                }}
                className="col-span-2 flex items-center justify-center gap-2 rounded-control border border-destructive/30 bg-destructive/10 px-3 py-2.5 text-sm font-medium text-destructive"
              >
                <LogOut className="h-4 w-4" />
                <span>Sign out</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Bottom Navigation: Dashboard, Attendance, Floating Plan My Day, Assignments, More */}
      <nav
        aria-label="Mobile navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid h-16 grid-cols-5 items-center border-t bg-card/95 backdrop-blur-md md:hidden"
      >
        <NavLink
          to="/dashboard"
          className={({ isActive }) =>
            cn(
              'flex flex-col items-center justify-center gap-1 text-[10px] font-medium sm:text-[11px]',
              isActive ? 'text-primary' : 'text-muted-foreground',
            )
          }
        >
          <LayoutDashboard className="h-4 w-4" />
          <span>Dashboard</span>
        </NavLink>

        <NavLink
          to="/attendance"
          className={({ isActive }) =>
            cn(
              'flex flex-col items-center justify-center gap-1 text-[10px] font-medium sm:text-[11px]',
              isActive ? 'text-primary' : 'text-muted-foreground',
            )
          }
        >
          <BookCheck className="h-4 w-4" />
          <span>Attendance</span>
        </NavLink>

        <div className="flex flex-col items-center justify-center">
          <Link
            to="/plan"
            aria-label="Plan My Day"
            className="-mt-6 flex h-12 w-12 items-center justify-center rounded-full bg-orbit-gradient text-white shadow-orbit-md ring-4 ring-background transition-transform active:scale-95"
          >
            <Wand2 className="h-5 w-5" />
          </Link>
          <span className="mt-0.5 text-[10px] font-semibold text-primary">Plan</span>
        </div>

        <NavLink
          to="/assignments"
          className={({ isActive }) =>
            cn(
              'flex flex-col items-center justify-center gap-1 text-[10px] font-medium sm:text-[11px]',
              isActive ? 'text-primary' : 'text-muted-foreground',
            )
          }
        >
          <CheckSquare className="h-4 w-4" />
          <span>Assignments</span>
        </NavLink>

        <button
          type="button"
          onClick={() => setMoreOpen((prev) => !prev)}
          aria-expanded={moreOpen}
          aria-label="More navigation options"
          className={cn(
            'flex flex-col items-center justify-center gap-1 text-[10px] font-medium sm:text-[11px]',
            moreOpen ? 'text-primary' : 'text-muted-foreground',
          )}
        >
          <MoreHorizontal className="h-4 w-4" />
          <span>More</span>
        </button>
      </nav>
    </>
  );
}
