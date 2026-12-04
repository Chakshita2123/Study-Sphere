import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { SubjectDto } from '@shared/types/domain';
import { attendanceKeys } from '../../api/attendance.api';
import { ApiClientError } from '../../api/client';
import { dashboardKeys } from '../../api/dashboard.api';
import { createSubjectApi, subjectKeys, updateSubjectApi } from '../../api/subjects.api';
import { useAuth } from '../../context/AuthContext';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input, Label, Select } from '../ui/input';
import { useToast } from '../ui/toast';

const SUBJECT_COLORS = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ec4899',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
];

const subjectFormSchema = z.object({
  name: z.string().trim().min(1, 'Subject name is required').max(80),
  code: z.string().trim().min(1, 'Subject code is required').max(20),
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  difficulty: z.number().int().min(1).max(5),
  attendanceTarget: z.number().min(1).max(100),
  weeklyStudyTargetHours: z.number().min(0.5).max(40),
});

type SubjectFormValues = z.infer<typeof subjectFormSchema>;

interface SubjectFormDialogProps {
  open: boolean;
  onClose: () => void;
  editingSubject?: SubjectDto | null;
}

export function SubjectFormDialog({
  open,
  onClose,
  editingSubject,
}: SubjectFormDialogProps) {
  const { user } = useAuth();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    reset,
    formState: { errors },
  } = useForm<SubjectFormValues>({
    resolver: zodResolver(subjectFormSchema),
    defaultValues: {
      name: '',
      code: '',
      color: '#6366f1',
      difficulty: 3,
      attendanceTarget: user?.defaultAttendanceTarget ?? 75,
      weeklyStudyTargetHours: 4,
    },
  });

  useEffect(() => {
    if (!open) return;
    reset(
      editingSubject
        ? {
            name: editingSubject.name,
            code: editingSubject.code,
            color: editingSubject.color,
            difficulty: editingSubject.difficulty,
            attendanceTarget: editingSubject.attendanceTarget,
            weeklyStudyTargetHours: editingSubject.weeklyStudyTargetHours,
          }
        : {
            name: '',
            code: '',
            color: '#6366f1',
            difficulty: 3,
            attendanceTarget: user?.defaultAttendanceTarget ?? 75,
            weeklyStudyTargetHours: 4,
          },
    );
  }, [open, editingSubject, user?.defaultAttendanceTarget, reset]);

  const selectedColor = watch('color');

  const mutation = useMutation({
    mutationFn: (values: SubjectFormValues) => {
      const payload = {
        ...values,
        code: values.code.toUpperCase(),
        difficulty: values.difficulty as 1 | 2 | 3 | 4 | 5,
      };
      return editingSubject
        ? updateSubjectApi(editingSubject.id, payload)
        : createSubjectApi(payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: subjectKeys.all });
      void queryClient.invalidateQueries({ queryKey: attendanceKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({
        variant: 'success',
        title: editingSubject ? 'Subject updated' : 'Subject added',
      });
      reset();
      onClose();
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not save subject',
        description:
          error instanceof ApiClientError ? error.message : 'Please check your input.',
      });
    },
  });

  const onSubmit = (values: SubjectFormValues) => {
    mutation.mutate(values);
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingSubject ? 'Edit Subject' : 'Add Subject'}
      description="Configure subject code, difficulty, attendance target, and weekly study hours."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Label htmlFor="subject-name">Subject Name</Label>
            <Input
              id="subject-name"
              placeholder="e.g., Operating Systems"
              {...register('name')}
            />
            {errors.name && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.name.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="subject-code">Code</Label>
            <Input
              id="subject-code"
              placeholder="CS301"
              className="uppercase"
              {...register('code')}
            />
            {errors.code && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.code.message}
              </p>
            )}
          </div>
        </div>

        <div>
          <Label>Color Tag</Label>
          <div className="flex flex-wrap gap-2">
            {SUBJECT_COLORS.map((hex) => (
              <button
                key={hex}
                type="button"
                onClick={() => setValue('color', hex)}
                className={cn(
                  'h-7 w-7 rounded-full border-2 transition-transform hover:scale-110',
                  selectedColor === hex ? 'border-foreground scale-110' : 'border-transparent',
                )}
                style={{ backgroundColor: hex }}
                aria-label={`Select color ${hex}`}
              />
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <Label htmlFor="subject-difficulty">Difficulty (1–5)</Label>
            <Select
              id="subject-difficulty"
              {...register('difficulty', { valueAsNumber: true })}
            >
              <option value={1}>1 — Very Easy</option>
              <option value={2}>2 — Easy</option>
              <option value={3}>3 — Moderate</option>
              <option value={4}>4 — Challenging</option>
              <option value={5}>5 — Very Hard</option>
            </Select>
          </div>

          <div>
            <Label htmlFor="subject-target">Attendance Target %</Label>
            <Input
              id="subject-target"
              type="number"
              min={1}
              max={100}
              {...register('attendanceTarget', { valueAsNumber: true })}
            />
            {errors.attendanceTarget && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.attendanceTarget.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="subject-weekly-hours">Weekly Target (hrs)</Label>
            <Input
              id="subject-weekly-hours"
              type="number"
              step="0.5"
              min={0.5}
              max={40}
              {...register('weeklyStudyTargetHours', { valueAsNumber: true })}
            />
            {errors.weeklyStudyTargetHours && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.weeklyStudyTargetHours.message}
              </p>
            )}
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {editingSubject ? 'Save Changes' : 'Add Subject'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
