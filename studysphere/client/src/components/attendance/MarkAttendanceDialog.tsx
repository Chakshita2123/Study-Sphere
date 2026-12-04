import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { SubjectDto } from '@shared/types/domain';
import { attendanceKeys, createAttendanceApi } from '../../api/attendance.api';
import { ApiClientError } from '../../api/client';
import { dashboardKeys } from '../../api/dashboard.api';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input, Label, Select } from '../ui/input';
import { useToast } from '../ui/toast';

function getTodayDateKey(timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone }).format(new Date());
}

const markAttendanceSchema = z.object({
  subjectId: z.string().min(1, 'Select a subject'),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a valid date'),
  slot: z.string().trim().min(1, 'Slot is required').max(30),
  status: z.enum(['present', 'absent', 'cancelled']),
  note: z.string().trim().max(200),
});

type MarkAttendanceValues = z.infer<typeof markAttendanceSchema>;

interface MarkAttendanceDialogProps {
  open: boolean;
  onClose: () => void;
  subjects: SubjectDto[];
  defaultSubjectId?: string;
  defaultDateKey?: string;
}

export function MarkAttendanceDialog({
  open,
  onClose,
  subjects,
  defaultSubjectId,
  defaultDateKey,
}: MarkAttendanceDialogProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const todayKey = getTodayDateKey(user?.timezone || 'Asia/Kolkata');

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<MarkAttendanceValues>({
    resolver: zodResolver(markAttendanceSchema),
    defaultValues: {
      subjectId: defaultSubjectId || subjects[0]?.id || '',
      dateKey: defaultDateKey || todayKey,
      slot: '1',
      status: 'present',
      note: '',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset({
      subjectId: defaultSubjectId || subjects[0]?.id || '',
      dateKey: defaultDateKey || todayKey,
      slot: '1',
      status: 'present',
      note: '',
    });
  }, [open, defaultSubjectId, defaultDateKey, subjects, todayKey, reset]);

  const mutation = useMutation({
    mutationFn: (values: MarkAttendanceValues) =>
      createAttendanceApi({
        subjectId: values.subjectId,
        dateKey: values.dateKey,
        slot: values.slot,
        status: values.status,
        note: values.note || undefined,
      }),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({ variant: 'success', title: 'Attendance recorded' });
      reset();
      onClose();
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not log attendance',
        description:
          error instanceof ApiClientError ? error.message : 'Please try another slot or date.',
      });
    },
  });

  const onSubmit = (values: MarkAttendanceValues) => {
    mutation.mutate(values);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Log Class Attendance"
      description="Record a class for a specific date and slot (e.g., 1, 2, Lab)."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <Label htmlFor="att-subject">Subject</Label>
          <Select id="att-subject" {...register('subjectId')}>
            {subjects.map((subject) => (
              <option key={subject.id} value={subject.id}>
                {subject.code} — {subject.name}
              </option>
            ))}
          </Select>
          {errors.subjectId && (
            <p className="mt-1 text-xs text-red-700 dark:text-destructive">
              {errors.subjectId.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="att-date">Date</Label>
            <Input
              id="att-date"
              type="date"
              className={cn(
                errors.dateKey &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              {...register('dateKey')}
            />
            {errors.dateKey && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.dateKey.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="att-slot">Slot</Label>
            <Input
              id="att-slot"
              placeholder="1 / Lab / 10:00"
              className={cn(
                errors.slot &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              {...register('slot')}
            />
            {errors.slot && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.slot.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="att-status">Status</Label>
            <Select id="att-status" {...register('status')}>
              <option value="present">Present</option>
              <option value="absent">Absent</option>
              <option value="cancelled">Cancelled</option>
            </Select>
          </div>
        </div>

        <div>
          <Label htmlFor="att-note">Note (optional)</Label>
          <Input id="att-note" placeholder="Topic covered or reason" {...register('note')} />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            Save Record
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
