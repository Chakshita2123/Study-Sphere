import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2, Sparkles } from 'lucide-react';
import { assignmentKeys } from '../../api/assignments.api';
import { attendanceKeys } from '../../api/attendance.api';
import { updateProfileApi } from '../../api/auth.api';
import { ApiClientError } from '../../api/client';
import { dashboardKeys } from '../../api/dashboard.api';
import { examKeys } from '../../api/exams.api';
import { planKeys } from '../../api/plans.api';
import {
  clearSampleDataApi,
  loadSampleDataApi,
  sampleDataKeys,
} from '../../api/sampleData.api';
import { sessionKeys } from '../../api/sessions.api';
import { subjectKeys } from '../../api/subjects.api';
import { timetableKeys } from '../../api/timetable.api';
import { useAuth } from '../../context/AuthContext';
import { markOnboardingLocallyDone } from '../../lib/onboarding';
import { cn } from '../../lib/utils';
import { Button } from '../ui/button';
import { useToast } from '../ui/toast';

export function useInvalidateAcademicQueries() {
  const queryClient = useQueryClient();

  return async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: dashboardKeys.all }),
      queryClient.invalidateQueries({ queryKey: subjectKeys.all }),
      queryClient.invalidateQueries({ queryKey: attendanceKeys.all }),
      queryClient.invalidateQueries({ queryKey: assignmentKeys.all }),
      queryClient.invalidateQueries({ queryKey: timetableKeys.all }),
      queryClient.invalidateQueries({ queryKey: examKeys.all }),
      queryClient.invalidateQueries({ queryKey: sessionKeys.all }),
      queryClient.invalidateQueries({ queryKey: planKeys.all }),
      queryClient.invalidateQueries({ queryKey: sampleDataKeys.status }),
    ]);
  };
}

export function useSampleDataMutations(onLoaded?: () => void, onCleared?: () => void) {
  const { user, setUser } = useAuth();
  const { toast } = useToast();
  const invalidateAll = useInvalidateAcademicQueries();

  const loadMutation = useMutation({
    mutationFn: async () => {
      const summary = await loadSampleDataApi();
      if (user && !user.onboardingCompleted) {
        try {
          const updated = await updateProfileApi({ onboardingCompleted: true });
          setUser(updated);
        } catch {
          // Non-fatal if profile flag fails; local storage still records completion
        }
      }
      if (user) {
        markOnboardingLocallyDone(user.id);
      }
      return summary;
    },
    onSuccess: async (summary) => {
      await invalidateAll();
      toast({
        variant: 'success',
        title: 'Sample semester data loaded',
        description: `Added ${summary.counts.subjects} subjects, timetable, assignments, and exams for your account.`,
      });
      onLoaded?.();
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not load sample data',
        description: error instanceof ApiClientError ? error.message : 'Please try again.',
      });
    },
  });

  const clearMutation = useMutation({
    mutationFn: clearSampleDataApi,
    onSuccess: async () => {
      await invalidateAll();
      toast({
        variant: 'success',
        title: 'Sample data cleared',
        description: 'Only sample records were removed. Your own data stays intact.',
      });
      onCleared?.();
    },
    onError: (error) => {
      toast({
        variant: 'error',
        title: 'Could not clear sample data',
        description: error instanceof ApiClientError ? error.message : 'Please try again.',
      });
    },
  });

  return { loadMutation, clearMutation };
}

interface LoadSampleDataLinkProps {
  variant?: 'link' | 'button';
  className?: string;
  onLoaded?: () => void;
}

export function LoadSampleDataAction({
  variant = 'link',
  className,
  onLoaded,
}: LoadSampleDataLinkProps) {
  const { loadMutation } = useSampleDataMutations(onLoaded);

  if (variant === 'button') {
    return (
      <Button
        type="button"
        variant="outline"
        disabled={loadMutation.isPending}
        onClick={() => loadMutation.mutate()}
        className={className}
      >
        {loadMutation.isPending ? (
          <Loader2 className="h-4 w-4 animate-spin" />
        ) : (
          <Sparkles className="h-4 w-4 text-primary" />
        )}
        {loadMutation.isPending ? 'Loading sample data...' : 'Load sample data'}
      </Button>
    );
  }

  return (
    <button
      type="button"
      disabled={loadMutation.isPending}
      onClick={() => loadMutation.mutate()}
      className={cn(
        'inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 disabled:opacity-60',
        className,
      )}
    >
      {loadMutation.isPending && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
      {loadMutation.isPending ? 'Loading sample data...' : 'Load sample data'}
    </button>
  );
}
