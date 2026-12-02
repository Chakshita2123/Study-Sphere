import {
  BarChart3,
  BookCheck,
  CalendarClock,
  CheckSquare,
  FolderOpen,
  LayoutDashboard,
  Sparkles,
  UserCircle2,
  Wand2,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  shortLabel: string;
  icon: LucideIcon;
  section: 'core' | 'insights' | 'account';
  highlight?: boolean;
}

export const NAV_ITEMS: NavItem[] = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    shortLabel: 'Home',
    icon: LayoutDashboard,
    section: 'core',
  },
  {
    to: '/plan',
    label: 'Plan My Day',
    shortLabel: 'Plan',
    icon: Wand2,
    section: 'core',
    highlight: true,
  },
  {
    to: '/attendance',
    label: 'Attendance',
    shortLabel: 'Attend',
    icon: BookCheck,
    section: 'core',
  },
  {
    to: '/assignments',
    label: 'Assignments',
    shortLabel: 'Tasks',
    icon: CheckSquare,
    section: 'core',
  },
  {
    to: '/timetable',
    label: 'Timetable & Exams',
    shortLabel: 'Schedule',
    icon: CalendarClock,
    section: 'core',
  },
  {
    to: '/productivity',
    label: 'Productivity',
    shortLabel: 'Focus',
    icon: BarChart3,
    section: 'insights',
  },
  {
    to: '/assistant',
    label: 'AI Assistant',
    shortLabel: 'AI',
    icon: Sparkles,
    section: 'insights',
  },
  {
    to: '/notes',
    label: 'Notes Library',
    shortLabel: 'Notes',
    icon: FolderOpen,
    section: 'insights',
  },
  {
    to: '/profile',
    label: 'Profile & Targets',
    shortLabel: 'Profile',
    icon: UserCircle2,
    section: 'account',
  },
];

export function getRouteTitle(pathname: string): string {
  const match = NAV_ITEMS.find((item) => pathname.startsWith(item.to));
  return match?.label ?? 'StudySphere';
}
