import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { SubjectDto, TimetableSlotDto, TimetableSlotType } from '@shared/types/domain';
import { ApiClientError } from '../../api/client';
import { dashboardKeys } from '../../api/dashboard.api';
import {
  createTimetableSlotApi,
  timetableKeys,
  updateTimetableSlotApi,
} from '../../api/timetable.api';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { SideSheet } from '../ui/dialog';
import { Input, Label, Select } from '../ui/input';
import { useToast } from '../ui/toast';

export const DAYS_OF_WEEK: Array<{
  value: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  label: string;
  short: string;
}> = [
  { value: 1, label: 'Monday', short: 'Mon' },
  { value: 2, label: 'Tuesday', short: 'Tue' },
  { value: 3, label: 'Wednesday', short: 'Wed' },
  { value: 4, label: 'Thursday', short: 'Thu' },
  { value: 5, label: 'Friday', short: 'Fri' },
  { value: 6, label: 'Saturday', short: 'Sat' },
  { value: 0, label: 'Sunday', short: 'Sun' },
];

const slotSchema = z
  .object({
    subjectId: z.string().min(1, 'Select a subject'),
    dayOfWeek: z.number().int().min(0).max(6),
    startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Invalid start time'),
    endTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Invalid end time'),
    room: z.string().trim().max(60),
    type: z.enum(['lecture', 'lab', 'tutorial']),
  })
  .refine((data) => data.endTime > data.startTime, {
    message: 'End time must be after start time',
    path: ['endTime'],
  });

type SlotFormValues = z.infer<typeof slotSchema>;

interface TimetableSlotDialogProps {
  open: boolean;
  onClose: () => void;
  subjects: SubjectDto[];
  editingSlot?: TimetableSlotDto | null;
  defaultDay?: 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

export function TimetableSlotDialog({
  open,
  onClose,
  subjects,
  editingSlot,
  defaultDay = 1,
}: TimetableSlotDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<SlotFormValues>({
    resolver: zodResolver(slotSchema),
    defaultValues: {
      subjectId: subjects[0]?.id ?? '',
      dayOfWeek: defaultDay,
      startTime: '09:00',
      endTime: '10:00',
      room: '',
      type: 'lecture',
    },
  });

  useEffect(() => {
    if (!open) return;
    reset(
      editingSlot
        ? {
            subjectId: editingSlot.subjectId,
            dayOfWeek: editingSlot.dayOfWeek,
            startTime: editingSlot.startTime,
            endTime: editingSlot.endTime,
            room: editingSlot.room ?? '',
            type: editingSlot.type ?? 'lecture',
          }
        : {
            subjectId: subjects[0]?.id ?? '',
            dayOfWeek: defaultDay,
            startTime: '09:00',
            endTime: '10:00',
            room: '',
            type: 'lecture',
          },
    );
  }, [open, editingSlot, defaultDay, subjects, reset]);

  const mutation = useMutation({
    mutationFn: (values: SlotFormValues) => {
      const payload = {
        subjectId: values.subjectId,
        dayOfWeek: values.dayOfWeek as 0 | 1 | 2 | 3 | 4 | 5 | 6,
        startTime: values.startTime,
        endTime: values.endTime,
        room: values.room || undefined,
        type: values.type as TimetableSlotType,
      };
      return editingSlot
        ? updateTimetableSlotApi(editingSlot.id, payload)
        : createTimetableSlotApi(payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: timetableKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({
        variant: 'success',
        title: editingSlot ? 'Class slot updated' : 'Class added to timetable',
      });
      reset();
      onClose();
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not save class slot',
        description: error instanceof ApiClientError ? error.message : 'Please try again.',
      });
    },
  });

  return (
    <SideSheet
      open={open}
      onClose={onClose}
      title={editingSlot ? 'Edit Class Slot' : 'Add Timetable Class'}
      description="Schedule a recurring weekly lecture, lab, or tutorial."
    >
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
        <div>
          <Label htmlFor="tt-subject">Subject</Label>
          <Select id="tt-subject" {...register('subjectId')}>
            {subjects.map((subj) => (
              <option key={subj.id} value={subj.id}>
                {subj.code} — {subj.name}
              </option>
            ))}
          </Select>
          {errors.subjectId && (
            <p className="mt-1 text-xs text-red-700 dark:text-destructive">
              {errors.subjectId.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="tt-day">Day of Week</Label>
            <Select id="tt-day" {...register('dayOfWeek', { valueAsNumber: true })}>
              {DAYS_OF_WEEK.map((day) => (
                <option key={day.value} value={day.value}>
                  {day.label}
                </option>
              ))}
            </Select>
          </div>

          <div>
            <Label htmlFor="tt-type">Class Type</Label>
            <Select id="tt-type" {...register('type')}>
              <option value="lecture">Lecture</option>
              <option value="lab">Lab</option>
              <option value="tutorial">Tutorial</option>
            </Select>
          </div>
        </div>

        <div>
          <Label htmlFor="tt-room">Room / Lab (optional)</Label>
          <Input id="tt-room" placeholder="e.g., LH-204" {...register('room')} />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <Label htmlFor="tt-start">Start Time</Label>
            <Input
              id="tt-start"
              type="time"
              className={cn(
                errors.startTime &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              {...register('startTime')}
            />
            {errors.startTime && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.startTime.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="tt-end">End Time</Label>
            <Input
              id="tt-end"
              type="time"
              className={cn(
                errors.endTime &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              {...register('endTime')}
            />
            {errors.endTime && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.endTime.message}
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="gradient" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {editingSlot ? 'Save Changes' : 'Add Class'}
          </Button>
        </div>
      </form>
    </SideSheet>
  );
}
