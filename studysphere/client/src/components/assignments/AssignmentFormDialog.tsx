import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import type { AssignmentDto, SubjectDto } from '@shared/types/domain';
import {
  assignmentKeys,
  createAssignmentApi,
  updateAssignmentApi,
} from '../../api/assignments.api';
import { ApiClientError } from '../../api/client';
import { dashboardKeys } from '../../api/dashboard.api';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { SideSheet } from '../ui/dialog';
import { Input, Label, Select, Textarea } from '../ui/input';
import { useToast } from '../ui/toast';

function toLocalDateTimeInputValue(iso?: string): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 2 * 86_400_000);
  if (!iso) {
    date.setHours(23, 59, 0, 0);
  }
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`;
}

const assignmentFormSchema = z.object({
  subjectId: z.string().min(1, 'Select a subject'),
  title: z.string().trim().min(1, 'Title is required').max(160),
  description: z.string().trim().max(1000),
  dueDateLocal: z.string().min(1, 'Due date is required'),
  priority: z.enum(['low', 'medium', 'high']),
  status: z.enum(['todo', 'in_progress', 'completed']),
  estimatedHours: z.number().min(0.25, 'Minimum 0.25 hours').max(100),
});

type AssignmentFormValues = z.infer<typeof assignmentFormSchema>;

interface AssignmentFormDialogProps {
  open: boolean;
  onClose: () => void;
  subjects: SubjectDto[];
  editingAssignment?: AssignmentDto | null;
}

export function AssignmentFormDialog({
  open,
  onClose,
  subjects,
  editingAssignment,
}: AssignmentFormDialogProps) {
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<AssignmentFormValues>({
    resolver: zodResolver(assignmentFormSchema),
    defaultValues: {
      subjectId: subjects[0]?.id ?? '',
      title: '',
      description: '',
      dueDateLocal: toLocalDateTimeInputValue(),
      priority: 'medium',
      status: 'todo',
      estimatedHours: 1,
    },
  });

  useEffect(() => {
    if (!open) return;
    reset(
      editingAssignment
        ? {
            subjectId: editingAssignment.subjectId,
            title: editingAssignment.title,
            description: editingAssignment.description ?? '',
            dueDateLocal: toLocalDateTimeInputValue(editingAssignment.dueDate),
            priority: editingAssignment.priority,
            status: editingAssignment.status,
            estimatedHours: editingAssignment.estimatedHours,
          }
        : {
            subjectId: subjects[0]?.id ?? '',
            title: '',
            description: '',
            dueDateLocal: toLocalDateTimeInputValue(),
            priority: 'medium',
            status: 'todo',
            estimatedHours: 1,
          },
    );
  }, [open, editingAssignment, subjects, reset]);

  const mutation = useMutation({
    mutationFn: (values: AssignmentFormValues) => {
      const dueIso = new Date(values.dueDateLocal).toISOString();
      const payload = {
        subjectId: values.subjectId,
        title: values.title,
        description: values.description || undefined,
        dueDate: dueIso,
        priority: values.priority,
        status: values.status,
        estimatedHours: values.estimatedHours,
      };
      return editingAssignment
        ? updateAssignmentApi(editingAssignment.id, payload)
        : createAssignmentApi(payload);
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: assignmentKeys.all });
      void queryClient.invalidateQueries({ queryKey: dashboardKeys.all });
      toast({
        variant: 'success',
        title: editingAssignment ? 'Assignment updated' : 'Assignment created',
      });
      reset();
      onClose();
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not save assignment',
        description:
          error instanceof ApiClientError ? error.message : 'Please check your input.',
      });
    },
  });

  const onSubmit = (values: AssignmentFormValues) => {
    mutation.mutate(values);
  };

  return (
    <SideSheet
      open={open}
      onClose={onClose}
      title={editingAssignment ? 'Edit Assignment' : 'New Assignment'}
      description="Track deadline, priority, and estimated study hours for Plan My Day."
    >
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
        <div>
          <Label htmlFor="asg-subject">Subject</Label>
          <Select
            id="asg-subject"
            className={cn(
              errors.subjectId &&
                'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
            )}
            {...register('subjectId')}
          >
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

        <div>
          <Label htmlFor="asg-title">Title</Label>
          <Input
            id="asg-title"
            placeholder="e.g., B+ Tree Indexing Lab"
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

        <div>
          <Label htmlFor="asg-desc">Description (optional)</Label>
          <Textarea
            id="asg-desc"
            placeholder="Submission requirements, rubric notes..."
            {...register('description')}
          />
          {errors.description && (
            <p className="mt-1 text-xs text-red-700 dark:text-destructive">
              {errors.description.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="asg-due">Due Date &amp; Time</Label>
            <Input
              id="asg-due"
              type="datetime-local"
              className={cn(
                errors.dueDateLocal &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              {...register('dueDateLocal')}
            />
            {errors.dueDateLocal && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.dueDateLocal.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="asg-hours">Estimated Hours</Label>
            <Input
              id="asg-hours"
              type="number"
              step="0.25"
              min={0.25}
              max={100}
              className={cn(
                errors.estimatedHours &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              {...register('estimatedHours', { valueAsNumber: true })}
            />
            {errors.estimatedHours && (
              <p className="mt-1 text-xs text-red-700 dark:text-destructive">
                {errors.estimatedHours.message}
              </p>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="asg-priority">Priority</Label>
            <Select id="asg-priority" {...register('priority')}>
              <option value="high">High</option>
              <option value="medium">Medium</option>
              <option value="low">Low</option>
            </Select>
          </div>

          <div>
            <Label htmlFor="asg-status">Status</Label>
            <Select id="asg-status" {...register('status')}>
              <option value="todo">To Do</option>
              <option value="in_progress">In Progress</option>
              <option value="completed">Completed</option>
            </Select>
          </div>
        </div>

        <div className="flex justify-end gap-2 border-t pt-4">
          <Button type="button" variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" variant="gradient" disabled={mutation.isPending}>
            {mutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
            {editingAssignment ? 'Save Changes' : 'Create Assignment'}
          </Button>
        </div>
      </form>
    </SideSheet>
  );
}
