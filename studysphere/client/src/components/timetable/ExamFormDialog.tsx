import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { ExamDto, SubjectDto } from '@shared/types/domain';
import { ApiClientError } from '../../api/client';
import { dashboardKeys } from '../../api/dashboard.api';
import { createExamApi, examKeys, updateExamApi } from '../../api/exams.api';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { Dialog } from '../ui/dialog';
import { Input, Label, Select } from '../ui/input';
import { useToast } from '../ui/toast';

function toLocalDateTimeInput(iso?: string): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 7 * 86_400_000);
  if (!iso) {
    date.setHours(9, 30, 0, 0);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

const examSchema = z.object({
  subjectId: z.string().min(1, 'Select a subject'),
  title: z.string().trim().min(1, 'Exam title is required').max(120),
  dateLocal: z.string().min(1, 'Exam date is required'),
  type: z.enum(['quiz', 'midsem', 'endsem']),
  weightage: z.number().min(0).max(100),
});

type ExamFormValues = z.infer<typeof examSchema>;

interface ExamFormDialogProps {
  open: boolean;
  onClose: () => void;
  subjects: SubjectDto[];
  editingExam?: ExamDto | null;
}

export function ExamFormDialog({
  open,
  onClose,
  subjects,
  editingExam,
}: ExamFormDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<ExamFormValues>({
    resolver: zodResolver(examSchema),
    values: editingExam
      ? {
          subjectId: editingExam.subjectId,
          title: editingExam.title,
          dateLocal: toLocalDateTimeInput(editingExam.date),
          type: editingExam.type,
          weightage: editingExam.weightage,
        }
      : {
          subjectId: subjects[0]?.id ?? '',
          title: '',
          dateLocal: toLocalDateTimeInput(),
          type: 'midsem',
          weightage: 25,
        },
  });

  const mutation = useMutation({
    mutationFn: (values: ExamFormValues) => {
      const payload = {
        subjectId: values.subjectId,
        title: values.title,
        date: new Date(values.dateLocal).toISOString(),
        type: values.type,
        weightage: values.weightage,
      };
      return editingExam ? updateExamApi(editingExam.id, payload) : createExamApi(payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: examKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({
        variant: 'success',
        title: editingExam ? 'Exam updated' : 'Exam scheduled',
      });
      reset();
      onClose();
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not save exam',
        description: error instanceof ApiClientError ? error.message : 'Please try again.',
      });
    },
  });

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={editingExam ? 'Edit Exam' : 'Schedule Exam'}
      description="Exams and their weightage feed directly into Plan My Day urgency ranking."
    >
      <form onSubmit={handleSubmit((v) => mutation.mutate(v))} className="space-y-4">
        <div>
          <Label htmlFor="ex-subject">Subject</Label>
          <Select id="ex-subject" {...register('subjectId')}>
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

        <div>
          <Label htmlFor="ex-title">Exam Title</Label>
          <Input
            id="ex-title"
            placeholder="e.g., Mid-Semester Exam"
            className={cn(
              errors.title &&
                'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
            )}
            {...register('title')}
          />
          {errors.title && (
            <p className="mt-1 text-xs text-red-700 dark:text-destructive">
              {errors.title.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="sm:col-span-2">
            <Label htmlFor="ex-date">Date &amp; Time</Label>
            <Input
              id="ex-date"
              type="datetime-local"
              className={cn(
                errors.dateLocal &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              {...register('dateLocal')}
            />
            {errors.dateLocal && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.dateLocal.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="ex-type">Type</Label>
            <Select id="ex-type" {...register('type')}>
              <option value="quiz">Quiz</option>
              <option value="midsem">Midsem</option>
              <option value="endsem">Endsem</option>
            </Select>
          </div>
        </div>

        <div>
          <Label htmlFor="ex-weight">Weightage (%)</Label>
          <Input
            id="ex-weight"
            type="number"
            min={0}
            max={100}
            className={cn(
              errors.weightage &&
                'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
            )}
            {...register('weightage', { valueAsNumber: true })}
          />
          {errors.weightage && (
            <p className="mt-1 text-xs text-red-700 dark:text-destructive">
              {errors.weightage.message}
            </p>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="gradient" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {editingExam ? 'Save Changes' : 'Schedule Exam'}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
