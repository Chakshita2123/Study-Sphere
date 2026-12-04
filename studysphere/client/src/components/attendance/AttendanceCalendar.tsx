import { useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { CalendarPlus, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import type { AttendanceRecordDto, SubjectDto } from '@shared/types/domain';
import { attendanceKeys, listAttendanceApi } from '../../api/attendance.api';
import { cn } from '../../lib/utils';
import { Badge } from '../ui/badge';
import { Button } from '../ui/button';
import { ErrorState } from '../ui/error-state';
import { SectionCard } from '../ui/section-card';
import { SkeletonCard } from '../ui/skeleton-card';

interface AttendanceCalendarProps {
  subjects: SubjectDto[];
  selectedSubjectId: string;
  onSelectSubject: (subjectId: string) => void;
  todayKey: string;
  onRequestLogDate: (subjectId: string, dateKey: string) => void;
  onRequestDeleteRecord: (record: AttendanceRecordDto) => void;
}

const WEEKDAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

function getMonthBounds(year: number, monthIndex: number) {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const monthNum = pad2(monthIndex + 1);
  return {
    from: `${year}-${monthNum}-01`,
    to: `${year}-${monthNum}-${pad2(daysInMonth)}`,
    daysInMonth,
  };
}

export function AttendanceCalendar({
  subjects,
  selectedSubjectId,
  onSelectSubject,
  todayKey,
  onRequestLogDate,
  onRequestDeleteRecord,
}: AttendanceCalendarProps) {
  const [todayY = 2026, todayM = 1] = todayKey.split('-').map(Number);
  const [viewYear, setViewYear] = useState(todayY);
  const [viewMonth, setViewMonth] = useState(todayM - 1);
  const [selectedDayKey, setSelectedDayKey] = useState<string>(todayKey);

  const effectiveSubjectId = selectedSubjectId || subjects[0]?.id || '';
  const activeSubject = subjects.find((s) => s.id === effectiveSubjectId);
  const { from, to, daysInMonth } = getMonthBounds(viewYear, viewMonth);

  const monthQuery = useQuery({
    queryKey: attendanceKeys.list({
      subjectId: effectiveSubjectId,
      from,
      to,
      limit: 100,
    }),
    queryFn: () =>
      listAttendanceApi({
        subjectId: effectiveSubjectId,
        from,
        to,
        limit: 100,
      }),
    enabled: Boolean(effectiveSubjectId),
  });

  const recordsByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecordDto[]>();
    for (const rec of monthQuery.data?.data ?? []) {
      const list = map.get(rec.dateKey) ?? [];
      list.push(rec);
      map.set(rec.dateKey, list);
    }
    return map;
  }, [monthQuery.data]);

  const monthLabel = new Intl.DateTimeFormat('en-IN', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(viewYear, viewMonth, 1));

  // Monday = 0 ... Sunday = 6
  const firstWeekday = (new Date(viewYear, viewMonth, 1).getDay() + 6) % 7;

  const goPrevMonth = () => {
    if (viewMonth === 0) {
      setViewYear((y) => y - 1);
      setViewMonth(11);
    } else {
      setViewMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (viewMonth === 11) {
      setViewYear((y) => y + 1);
      setViewMonth(0);
    } else {
      setViewMonth((m) => m + 1);
    }
  };

  const jumpToToday = () => {
    setViewYear(todayY);
    setViewMonth(todayM - 1);
    setSelectedDayKey(todayKey);
  };

  const selectedRecords = recordsByDate.get(selectedDayKey) ?? [];

  if (subjects.length === 0) return null;

  return (
    <SectionCard
      title="Calendar History by Subject"
      description="Inspect daily class logs per subject or click any date to add or review entries."
      action={
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={goPrevMonth}
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          <span className="min-w-[126px] text-center font-display text-sm font-semibold tabular-nums">
            {monthLabel}
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={goNextMonth}
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </Button>
          {(viewYear !== todayY || viewMonth !== todayM - 1) && (
            <Button type="button" variant="ghost" size="sm" onClick={jumpToToday}>
              Today
            </Button>
          )}
        </div>
      }
    >
      <div className="space-y-5">
        {/* Subject Pills */}
        <div
          className="flex flex-wrap gap-2"
          role="tablist"
          aria-label="Select subject for calendar history"
        >
          {subjects.map((subj) => {
            const active = subj.id === effectiveSubjectId;
            return (
              <button
                key={subj.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectSubject(subj.id)}
                className={cn(
                  'inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40',
                  active
                    ? 'border-primary bg-primary/10 text-primary shadow-orbit-sm'
                    : 'bg-background/70 text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{ backgroundColor: subj.color }}
                />
                <span>{subj.code}</span>
                <span className="hidden sm:inline">· {subj.name}</span>
              </button>
            );
          })}
        </div>

        {monthQuery.isLoading ? (
          <SkeletonCard lines={4} />
        ) : monthQuery.isError ? (
          <ErrorState
            title="Could not load calendar history"
            description="Unable to fetch attendance records for this month."
            onRetry={() => void monthQuery.refetch()}
          />
        ) : (
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Month Grid */}
            <div className="lg:col-span-8">
              <div className="grid grid-cols-7 gap-1 text-center text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                {WEEKDAY_LABELS.map((day) => (
                  <div key={day} className="py-1.5">
                    {day}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstWeekday }).map((_, idx) => (
                  <div key={`empty-${idx}`} aria-hidden="true" className="h-12 sm:h-14" />
                ))}

                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const dayNum = idx + 1;
                  const dateKey = `${viewYear}-${pad2(viewMonth + 1)}-${pad2(dayNum)}`;
                  const dayRecords = recordsByDate.get(dateKey) ?? [];
                  const isToday = dateKey === todayKey;
                  const isSelected = dateKey === selectedDayKey;

                  const presentCount = dayRecords.filter((r) => r.status === 'present').length;
                  const absentCount = dayRecords.filter((r) => r.status === 'absent').length;
                  const cancelledCount = dayRecords.filter((r) => r.status === 'cancelled').length;

                  return (
                    <button
                      key={dateKey}
                      type="button"
                      onClick={() => setSelectedDayKey(dateKey)}
                      aria-label={`${dateKey}: ${presentCount} present, ${absentCount} absent, ${cancelledCount} cancelled`}
                      aria-pressed={isSelected}
                      className={cn(
                        'flex h-12 flex-col items-center justify-between rounded-control border p-1.5 text-xs transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 sm:h-14 sm:p-2',
                        isSelected
                          ? 'border-primary bg-primary/10 shadow-orbit-sm'
                          : 'bg-background/60 hover:bg-muted/70',
                        isToday && !isSelected && 'border-teal-brand/60',
                      )}
                    >
                      <span
                        className={cn(
                          'font-medium tabular-nums leading-none',
                          isToday
                            ? 'rounded-full bg-orbit-gradient px-1.5 py-0.5 text-[11px] font-bold text-white'
                            : 'text-foreground',
                        )}
                      >
                        {dayNum}
                      </span>

                      <div className="flex min-h-[8px] items-center gap-1">
                        {dayRecords.slice(0, 3).map((rec) => (
                          <span
                            key={rec.id}
                            className={cn(
                              'h-1.5 w-1.5 rounded-full sm:h-2 sm:w-2',
                              rec.status === 'present' && 'bg-success',
                              rec.status === 'absent' && 'bg-destructive',
                              rec.status === 'cancelled' && 'bg-muted-foreground/50',
                            )}
                          />
                        ))}
                        {dayRecords.length > 3 && (
                          <span className="text-[9px] font-bold text-muted-foreground tabular-nums">
                            +{dayRecords.length - 3}
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-success" />
                  Present
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-destructive" />
                  Absent
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full bg-muted-foreground/50" />
                  Cancelled
                </span>
              </div>
            </div>

            {/* Selected Day Inspector */}
            <div className="flex flex-col justify-between rounded-card border bg-background/70 p-4 lg:col-span-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2 border-b pb-2.5">
                  <div>
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Selected Date
                    </p>
                    <p className="font-display text-base font-semibold tabular-nums">
                      {selectedDayKey}
                    </p>
                  </div>
                  {activeSubject && (
                    <Badge variant="secondary">{activeSubject.code}</Badge>
                  )}
                </div>

                {selectedRecords.length === 0 ? (
                  <p className="py-4 text-xs text-muted-foreground">
                    No {activeSubject?.code ?? 'subject'} classes logged on {selectedDayKey}.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {selectedRecords.map((rec) => (
                      <div
                        key={rec.id}
                        className="flex items-center justify-between gap-2 rounded-control border bg-card px-3 py-2"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <Badge
                              variant={
                                rec.status === 'present'
                                  ? 'success'
                                  : rec.status === 'absent'
                                    ? 'destructive'
                                    : 'secondary'
                              }
                            >
                              {rec.status}
                            </Badge>
                            <span className="font-mono text-[11px] text-muted-foreground">
                              Slot {rec.slot}
                            </span>
                          </div>
                          {rec.note && (
                            <p className="mt-1 truncate text-xs text-muted-foreground">
                              {rec.note}
                            </p>
                          )}
                        </div>
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete slot ${rec.slot} on ${rec.dateKey}`}
                          onClick={() => onRequestDeleteRecord(rec)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-muted-foreground hover:text-destructive" />
                        </Button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {effectiveSubjectId && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="mt-4 w-full"
                  onClick={() => onRequestLogDate(effectiveSubjectId, selectedDayKey)}
                >
                  <CalendarPlus className="h-3.5 w-3.5" />
                  Log slot on {selectedDayKey}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>
    </SectionCard>
  );
}
