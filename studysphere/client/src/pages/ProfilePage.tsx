import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { Loader2, Save } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { updateProfileApi } from '../api/auth.api';
import { ApiClientError } from '../api/client';
import { Button } from '../components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/card';
import { Input, Label, Select } from '../components/ui/input';
import { useToast } from '../components/ui/toast';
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
  const { toast } = useToast();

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

  const onSubmit = (values: ProfileFormValues) => {
    mutation.mutate(values);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Profile & Academic Targets</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Customize your campus details, timezone, and default attendance or daily study goals.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Student Preferences</CardTitle>
          <CardDescription>
            Timezone controls how &ldquo;today&rdquo;, timetables, and deadlines are calculated.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <Label htmlFor="profile-name">Full Name</Label>
                <Input id="profile-name" type="text" {...register('name')} />
                {errors.name && (
                  <p className="mt-1 text-xs text-destructive">{errors.name.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="profile-email">Email</Label>
                <Input
                  id="profile-email"
                  type="email"
                  disabled
                  value={user?.email ?? ''}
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
              </div>

              <div>
                <Label htmlFor="profile-semester">Current Semester</Label>
                <Input
                  id="profile-semester"
                  type="text"
                  placeholder="e.g., Semester 5"
                  {...register('semester')}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div>
                <Label htmlFor="profile-timezone">Timezone</Label>
                <Select id="profile-timezone" {...register('timezone')}>
                  {COMMON_TIMEZONES.map((tz) => (
                    <option key={tz} value={tz}>
                      {tz}
                    </option>
                  ))}
                </Select>
                {errors.timezone && (
                  <p className="mt-1 text-xs text-destructive">{errors.timezone.message}</p>
                )}
              </div>

              <div>
                <Label htmlFor="profile-attendance">Attendance Target (%)</Label>
                <Input
                  id="profile-attendance"
                  type="number"
                  min={1}
                  max={100}
                  {...register('defaultAttendanceTarget', { valueAsNumber: true })}
                />
                {errors.defaultAttendanceTarget && (
                  <p className="mt-1 text-xs text-destructive">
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
              <Button type="submit" disabled={mutation.isPending}>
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
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
