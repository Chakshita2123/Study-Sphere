import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { CheckCircle2, Loader2, Save } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { updateProfileApi } from '../api/auth.api';
import { ApiClientError } from '../api/client';
import { useAuth } from '../context/AuthContext';

const profileSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  college: z.string().trim().max(120),
  semester: z.string().trim().max(40),
  timezone: z.string().trim().min(1, 'Timezone is required'),
  defaultAttendanceTarget: z.number().min(1).max(100),
  dailyStudyTargetHours: z.number().min(0.5).max(16),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

const COMMON_TIMEZONES = [
  'Asia/Kolkata',
  'UTC',
  'America/New_York',
  'America/Los_Angeles',
  'Europe/London',
  'Asia/Singapore',
];

export function ProfilePage() {
  const { user, setUser } = useAuth();
  const [statusMessage, setStatusMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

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
      setStatusMessage({ type: 'success', text: 'Profile preferences saved.' });
    },
    onError: (error) => {
      const msg =
        error instanceof ApiClientError ? error.message : 'Failed to update profile.';
      setStatusMessage({ type: 'error', text: msg });
    },
  });

  const onSubmit = (values: ProfileFormValues) => {
    setStatusMessage(null);
    mutation.mutate(values);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Profile & Academic Targets</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Customize your campus details, timezone, and default attendance/study goals.
        </p>
      </div>

      <div className="rounded-2xl border bg-card p-6 shadow-sm">
        {statusMessage && (
          <div
            role="status"
            className={`mb-5 flex items-center gap-2 rounded-lg border px-3.5 py-2.5 text-sm ${
              statusMessage.type === 'success'
                ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : 'border-destructive/30 bg-destructive/10 text-destructive'
            }`}
          >
            {statusMessage.type === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" />}
            <span>{statusMessage.text}</span>
          </div>
        )}

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-name" className="mb-1.5 block text-sm font-medium">
                Full Name
              </label>
              <input
                id="profile-name"
                type="text"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                {...register('name')}
              />
              {errors.name && (
                <p className="mt-1 text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="profile-email" className="mb-1.5 block text-sm font-medium">
                Email
              </label>
              <input
                id="profile-email"
                type="email"
                disabled
                value={user?.email ?? ''}
                className="h-10 w-full cursor-not-allowed rounded-lg border border-input bg-muted px-3 text-sm text-muted-foreground"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="profile-college" className="mb-1.5 block text-sm font-medium">
                College / University
              </label>
              <input
                id="profile-college"
                type="text"
                placeholder="e.g., NIT Trichy"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                {...register('college')}
              />
            </div>

            <div>
              <label htmlFor="profile-semester" className="mb-1.5 block text-sm font-medium">
                Current Semester
              </label>
              <input
                id="profile-semester"
                type="text"
                placeholder="e.g., Semester 5"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                {...register('semester')}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div>
              <label htmlFor="profile-timezone" className="mb-1.5 block text-sm font-medium">
                Timezone
              </label>
              <select
                id="profile-timezone"
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                {...register('timezone')}
              >
                {COMMON_TIMEZONES.map((tz) => (
                  <option key={tz} value={tz}>
                    {tz}
                  </option>
                ))}
              </select>
              {errors.timezone && (
                <p className="mt-1 text-xs text-destructive">{errors.timezone.message}</p>
              )}
            </div>

            <div>
              <label htmlFor="profile-attendance" className="mb-1.5 block text-sm font-medium">
                Attendance Target (%)
              </label>
              <input
                id="profile-attendance"
                type="number"
                min={1}
                max={100}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                {...register('defaultAttendanceTarget', { valueAsNumber: true })}
              />
              {errors.defaultAttendanceTarget && (
                <p className="mt-1 text-xs text-destructive">
                  {errors.defaultAttendanceTarget.message}
                </p>
              )}
            </div>

            <div>
              <label htmlFor="profile-hours" className="mb-1.5 block text-sm font-medium">
                Daily Study Target (hrs)
              </label>
              <input
                id="profile-hours"
                type="number"
                step="0.5"
                min={0.5}
                max={16}
                className="h-10 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-ring/25"
                {...register('dailyStudyTargetHours', { valueAsNumber: true })}
              />
              {errors.dailyStudyTargetHours && (
                <p className="mt-1 text-xs text-destructive">
                  {errors.dailyStudyTargetHours.message}
                </p>
              )}
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={mutation.isPending}
              className="inline-flex h-10 items-center gap-2 rounded-lg bg-primary px-5 text-sm font-semibold text-primary-foreground transition hover:opacity-95 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {mutation.isPending ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Save changes
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
