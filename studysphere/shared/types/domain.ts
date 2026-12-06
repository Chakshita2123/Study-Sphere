export type AttendanceStatus = 'present' | 'absent' | 'cancelled';
export type AssignmentPriority = 'low' | 'medium' | 'high';
export type AssignmentStatus = 'todo' | 'in_progress' | 'completed';
export type DeadlineStatus = 'completed' | 'overdue' | 'due_today' | 'due_this_week' | 'upcoming';
export type TimetableSlotType = 'lecture' | 'lab' | 'tutorial';
export type ExamType = 'quiz' | 'midsem' | 'endsem';
export type StudyBlockStatus = 'pending' | 'done' | 'missed';
export type StudyBlockType = 'study' | 'break';
export type StudyMood = 'energetic' | 'normal' | 'tired';
export type PlanAiStatus = 'ok' | 'fallback';
export type TaskRefType = 'assignment' | 'revision' | 'catchup';

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  college: string;
  semester: string;
  timezone: string;
  defaultAttendanceTarget: number;
  dailyStudyTargetHours: number;
  avatarUrl?: string;
  authProvider?: 'local' | 'google' | 'both';
  onboardingCompleted?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SubjectDto {
  id: string;
  userId: string;
  name: string;
  code: string;
  color: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  attendanceTarget: number;
  weeklyStudyTargetHours: number;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ExamDto {
  id: string;
  userId: string;
  subjectId: string;
  title: string;
  date: string;
  startTime?: string;
  type: ExamType;
  weightage?: number;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface AttendanceRecordDto {
  id: string;
  userId: string;
  subjectId: string;
  dateKey: string;
  slot: string;
  status: AttendanceStatus;
  note?: string;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface SubjectAttendanceSummary {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  color: string;
  targetPercentage: number;
  attended: number;
  totalHeld: number;
  percentage: number;
  classesCanMiss: number;
  classesMustAttend: number;
  isBelowTarget: boolean;
}

export interface AssignmentDto {
  id: string;
  userId: string;
  subjectId: string;
  title: string;
  description?: string;
  dueDate: string;
  priority: AssignmentPriority;
  status: AssignmentStatus;
  estimatedHours: number;
  isOverdue: boolean;
  deadlineStatus?: DeadlineStatus;
  completedAt?: string;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TimetableSlotDto {
  id: string;
  userId: string;
  subjectId: string;
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  startTime: string;
  endTime: string;
  room?: string;
  type: TimetableSlotType;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface ScoreBreakdownDto {
  deadlineUrgency: number;
  examProximityWeight: number;
  priority: number;
  subjectDifficulty: number;
  attendanceRisk: number;
  remainingEffort: number;
}

export interface StudyBlockDto {
  blockId: string;
  type: StudyBlockType;
  taskRef?: TaskRefType;
  title: string;
  subjectId?: string;
  assignmentId?: string;
  examId?: string;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  score: number;
  scoreBreakdown?: ScoreBreakdownDto;
  reason: string;
  status: StudyBlockStatus;
  sessionId?: string;
}

export interface UnscheduledTaskDto {
  title: string;
  subjectId?: string;
  taskRef?: TaskRefType;
  assignmentId?: string;
  examId?: string;
  remainingMinutes: number;
  score: number;
  reason: string;
}

export interface StudyPlanDto {
  id: string;
  userId: string;
  dateKey: string;
  availableHours: number;
  mood?: StudyMood;
  userNote?: string;
  summary: string;
  aiStatus: PlanAiStatus;
  usedFallback: boolean;
  blocks: StudyBlockDto[];
  unscheduled: UnscheduledTaskDto[];
  createdAt: string;
  updatedAt: string;
}

export interface StudySessionDto {
  id: string;
  userId: string;
  subjectId?: string;
  startedAt: string;
  durationMinutes: number;
  dateKey: string;
  source: 'manual' | 'plan' | 'pomodoro';
  planId?: string;
  planBlockId?: string;
  clientRoundId?: string;
  note?: string;
  isSample?: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WeeklyStudyDayPoint {
  dateKey: string;
  label: string;
  minutes: number;
  hours: number;
}

export interface SubjectStudyBreakdown {
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  color: string;
  minutes: number;
  hours: number;
  weeklyTargetHours: number;
}

export interface ProductiveTimeWindowDto {
  label: string;
  startHour: number;
  endHour: number;
  minutes: number;
}

export interface SessionAnalyticsDto {
  days: number;
  totalMinutes: number;
  totalHours: number;
  todayHours: number;
  dailyTargetHours: number;
  weeklyTargetHours: number;
  todayProgressPct: number;
  weeklyProgressPct: number;
  streakDays: number;
  bestDay: WeeklyStudyDayPoint | null;
  focusRoundsToday: number;
  weeklyFocusMinutes: number;
  bestFocusDay: WeeklyStudyDayPoint | null;
  averageFocusDurationMinutes: number;
  weeklyConsistencyDays: number;
  mostProductiveWindow: ProductiveTimeWindowDto | null;
  weeklyCompletedFocusRounds: number;
  weeklyInterruptedFocusRounds: number;
  dailySeries: WeeklyStudyDayPoint[];
  perSubject: SubjectStudyBreakdown[];
}

export interface AiExplainResult {
  topic: string;
  subjectName?: string;
  level?: 'simple' | 'detailed' | 'beginner' | 'intermediate' | 'exam_prep';
  explanation: string;
  keyPoints: string[];
  example?: string;
  commonMistake?: string;
}

export interface AiSummarizeResult {
  summary: string;
  style?: 'short' | 'bullets' | 'exam-notes';
  keyTakeaways: string[];
  termsToRemember: Array<{
    term: string;
    definition: string;
  }>;
}

export interface AiMcqItem {
  id: string;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface AiShortAnswerItem {
  id: string;
  question: string;
  modelAnswer: string;
  sampleAnswer?: string;
  keyPoints: string[];
}

export interface AiQuizResult {
  subjectName?: string;
  topic?: string;
  difficulty?: 'easy' | 'medium' | 'hard';
  mcqs: AiMcqItem[];
  shortAnswers: AiShortAnswerItem[];
}

export interface NoteDto {
  id: string;
  userId: string;
  subjectId: string;
  title: string;
  tags: string[];
  originalFileName: string;
  fileSizeBytes: number;
  createdAt: string;
  updatedAt: string;
}

export type NextMoveActionType = 'open_assignment' | 'start_plan' | 'open_attendance';

export interface NextMoveItemDto {
  id: string;
  kind: 'assignment' | 'exam' | 'catchup';
  priority: AssignmentPriority;
  title: string;
  subjectId: string;
  subjectCode: string;
  subjectName: string;
  subjectColor: string;
  why: string;
  score: number;
  actionType: NextMoveActionType;
  assignmentId?: string;
  examId?: string;
}

export type UrgentAlertKind = 'overdue_assignment' | 'imminent_exam' | 'attendance_risk';

export interface DashboardUrgentAlertDto {
  id: string;
  kind: UrgentAlertKind;
  title: string;
  detail: string;
  linkTo: '/assignments' | '/timetable' | '/attendance';
}

export interface SampleDataSummaryDto {
  hasSampleData: boolean;
  counts: {
    subjects: number;
    attendanceRecords: number;
    timetableSlots: number;
    assignments: number;
    exams: number;
    studySessions: number;
  };
}

export interface DashboardDto {
  todayDateKey: string;
  subjects: SubjectDto[];
  attendance: {
    overall: {
      attended: number;
      totalHeld: number;
      percentage: number;
      subjectsBelowTarget: number;
    };
    subjects: SubjectAttendanceSummary[];
  };
  upcomingDeadlines: AssignmentDto[];
  upcomingExams: ExamDto[];
  todayTimetable: TimetableSlotDto[];
  todayPlan: StudyPlanDto | null;
  weeklyStudyHours: WeeklyStudyDayPoint[];
  weeklyTotalHours: number;
  todayLoggedHours: number;
  nextMoves: NextMoveItemDto[];
  urgentAlerts: DashboardUrgentAlertDto[];
  hasSampleData: boolean;
}
