import { useMemo } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Building2,
  GraduationCap,
  Loader2,
  LogOut,
  Moon,
  Save,
  Sun,
  Target,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { updateProfileApi } from '../api/auth.api';
import { ApiClientError } from '../api/client';
import { dashboardKeys } from '../api/dashboard.api';
import { Button } from '../components/ui/button';
import { ErrorState } from '../components/ui/error-state';
import { Input, Label, Select } from '../components/ui/input';
import { PageHeader } from '../components/ui/page-header';
import { SectionCard } from '../components/ui/section-card';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { cn } from '../lib/utils';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  college: z.string().trim().max(120),
  semester: z.string().trim().max(40),
  timezone: z.string().trim().min(1, 'Timezone is required'),
  defaultAttendanceTarget: z.number().min(1, 'Min 1%').max(100, 'Max 100%'),
  dailyStudyTargetHours: z.number().min(0.5, 'Min 0.5 hrs').max(16, 'Max 16 hrs'),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const BASE_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Asia/Singapore',
];

export function ProfilePage() {
  const { user, setUser, logout, refreshUser } = useAuth();
  const { theme, setTheme } = useTheme();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const timezoneOptions = useMemo(() => {
    if (user?.timezone && !BASE_TIMEZONES.includes(user.timezone)) {
      return [user.timezone, ...BASE_TIMEZONES];
    }
    return BASE_TIMEZONES;
  }, [user?.timezone]);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    values: {
      name: user?.name ?? '',
      college: user?.college ?? '',
      semester: user?.semester ?? '',
      timezone: user?.timezone ?? 'Asia/Kolkata',
      defaultAttendanceTarget: user?.defaultAttendanceTarget ?? 75,
      dailyStudyTargetHours: user?.dailyStudyTargetHours ?? 4,
    },
  });

  const mutation = useMutation({
    mutationFn: updateProfileApi,
    onSuccess: (updated) => {
      setUser(updated);
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({
        variant: 'success',
        title: 'Profile updated',
        description: 'Your academic targets and timezone preferences were saved.',
      });
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not save profile',
        description:
          error instanceof ApiClientError ? error.message : 'Please try again in a moment.',
      });
    },
  });

  if (!user) {
    return (
      <ErrorState
        title="Could not load profile"
        description="Unable to read your student profile right now."
        onRetry={() => void refreshUser()}
      />
    );
  }

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="space-y-8">
      <PageHeader
        eyebrow="Account & Preferences"
        title="Profile & Settings"
        description="Customize your campus details, timezone, academic targets, and Orbit theme."
      />

      {/* Student Identity Summary Banner */}
      <div className="flex flex-col gap-4 rounded-card border bg-card p-5 shadow-orbit-sm sm:flex-row sm:items-center sm:justify-between sm:p-6">
        <div className="flex min-w-0 items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-card bg-orbit-gradient font-display text-lg font-bold text-white shadow-orbit-sm">
            {initials || 'S'}
          </div>
          <div className="min-w-0">
            <h2 className="truncate font-display text-xl font-bold">{user.name}</h2>
            <p className="truncate text-sm text-muted-foreground">{user.email}</p>
            <div className="mt-1.5 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
              {user.college && (
                <span className="inline-flex items-center gap-1">
                  <Building2 className="h-3.5 w-3.5 text-primary" />
                  {user.college}
                </span>
              )}
              {user.semester && (
                <span className="inline-flex items-center gap-1">
                  <GraduationCap className="h-3.5 w-3.5 text-primary" />
                  {user.semester}
                </span>
              )}
              <span className="inline-flex items-center gap-1 tabular-nums">
                <Target className="h-3.5 w-3.5 text-primary" />
                {user.defaultAttendanceTarget}% attendance · {user.dailyStudyTargetHours}h/day
              </span>
            </div>
          </div>
        </div>

        <Button
          type="button"
          variant="outline"
          onClick={() => void logout()}
          className="shrink-0 text-red-700 hover:bg-destructive/10 dark:text-destructive"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Academic & Profile Preferences */}
        <SectionCard
          title="Student & Target Preferences"
          description="Timezone controls how today's lectures, attendance logs, and deadlines are grouped."
          className="lg:col-span-8"
        >
          <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="profile-name">Full Name</Label>
                <Input
                  id="profile-name"
                  type="text"
                  className={cn(
                    errors.name &&
                      'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
                  )}
                  {...register('name')}
                />
                {errors.name && (
                  <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                    {errors.name.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="profile-email">Email</Label>
                <Input
                  id="profile-email"
                  type="email"
                  disabled
                  value={user.email}
                  className="bg-muted text-muted-foreground"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="profile-college">College / University</Label>
                <Input
                  id="profile-college"
                  type="text"
                  placeholder="e.g., NIT Trichy"
                  {...register('college')}
                />
                {errors.college && (
                  <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                    {errors.college.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="profile-semester">Current Semester</Label>
                <Input
                  id="profile-semester"
                  type="text"
                  placeholder="e.g., Semester 5"
                  {...register('semester')}
                />
                {errors.semester && (
                  <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                    {errors.semester.message}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="profile-timezone">Timezone</Label>
                <Select id="profile-timezone" {...register('timezone')}>
                  {timezoneOptions.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
                {errors.timezone && (
                  <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                    {errors.timezone.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="profile-attendance">Attendance Target (%)</Label>
                <Input
                  id="profile-attendance"
                  type="number"
                  min={1}
                  max={100}
                  className={cn(
                    'tabular-nums',
                    errors.defaultAttendanceTarget &&
                      'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
                  )}
                  {...register('defaultAttendanceTarget', { valueAsNumber: true })}
                />
                {errors.defaultAttendanceTarget && (
                  <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                    {errors.defaultAttendanceTarget.message}
                  </p>
                )}
              </div>

              <div>
                <Label htmlFor="profile-hours">Daily Study Target (hrs)</Label>
                <Input
                  id="profile-hours"
                  type="number"
                  step="0.5"
                  min={0.5}
                  max={16}
                  className={cn(
                    'tabular-nums',
                    errors.dailyStudyTargetHours &&
                      'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
                  )}
                  {...register('dailyStudyTargetHours', { valueAsNumber: true })}
                />
                {errors.dailyStudyTargetHours && (
                  <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                    {errors.dailyStudyTargetHours.message}
                  </p>
                )}
              </div>
            </div>

            <div className="flex justify-end border-t pt-4">
              <Button type="submit" variant="gradient" disabled={mutation.isPending}>
                {mutation.isPending ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Saving...
                  </>
                ) : (
                  <>
                    <Save className="h-4 w-4" />
                    Save Changes
                  </>
                )}
              </Button>
            </div>
          </form>
        </SectionCard>

        {/* Orbit Appearance Settings */}
        <SectionCard
          title="Orbit Appearance"
          description="Choose your preferred workspace theme."
          className="lg:col-span-4 lg:self-start"
          contentClassName="space-y-3"
        >
          <div role="radiogroup" aria-label="Color theme" className="space-y-2.5">
            <button
              type="button"
              role="radio"
              aria-checked={theme === 'light'}
              onClick={() => setTheme('light')}
              className={cn(
                'flex w-full items-center gap-3 rounded-card border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                theme === 'light'
                  ? 'border-primary bg-primary/10 shadow-orbit-sm'
                  : 'bg-background/60 hover:bg-muted/70',
              )}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-amber-500/15 text-amber-700 dark:text-warning">
                <Sun className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold">Warm Paper (Light)</p>
                <p className="text-xs text-muted-foreground">#FAF8F4 calm paper surface</p>
              </div>
            </button>

            <button
              type="button"
              role="radio"
              aria-checked={theme === 'dark'}
              onClick={() => setTheme('dark')}
              className={cn(
                'flex w-full items-center gap-3 rounded-card border p-3.5 text-left transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                theme === 'dark'
                  ? 'border-primary bg-primary/10 shadow-orbit-sm'
                  : 'bg-background/60 hover:bg-muted/70',
              )}
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-control bg-primary/15 text-primary">
                <Moon className="h-4 w-4" />
              </span>
              <div>
                <p className="text-sm font-semibold">Deep Orbit (Dark)</p>
                <p className="text-xs text-muted-foreground">#0E1224 low-glare night mode</p>
              </div>
            </button>
          </div>
        </SectionCard>
      </div>
    </div>
  );
}
