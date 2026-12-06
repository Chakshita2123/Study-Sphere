import mongoose, { type Document, Schema } from 'mongoose';
import type {
  PlanAiStatus,
  ScoreBreakdownDto,
  StudyBlockDto,
  StudyBlockStatus,
  StudyBlockType,
  StudyMood,
  StudyPlanDto,
  TaskRefType,
  UnscheduledTaskDto,
} from '@shared/types/domain';

export interface StudyBlockSubdoc {
  blockId: string;
  type: StudyBlockType;
  taskRef?: TaskRefType;
  title: string;
  subjectId?: mongoose.Types.ObjectId;
  assignmentId?: mongoose.Types.ObjectId;
  examId?: mongoose.Types.ObjectId;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  score: number;
  scoreBreakdown?: ScoreBreakdownDto;
  reason: string;
  status: StudyBlockStatus;
  sessionId?: mongoose.Types.ObjectId;
}

export interface UnscheduledTaskSubdoc {
  title: string;
  subjectId?: mongoose.Types.ObjectId;
  taskRef?: TaskRefType;
  assignmentId?: mongoose.Types.ObjectId;
  examId?: mongoose.Types.ObjectId;
  remainingMinutes: number;
  score: number;
  reason: string;
}

export interface StudyPlanDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  dateKey: string;
  availableHours: number;
  mood?: StudyMood;
  userNote?: string;
  summary: string;
  aiStatus?: PlanAiStatus;
  usedFallback: boolean;
  blocks: StudyBlockSubdoc[];
  unscheduled?: UnscheduledTaskSubdoc[];
  isSample?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const scoreBreakdownSchema = new Schema<ScoreBreakdownDto>(
  {
    deadlineUrgency: { type: Number, required: true, default: 0 },
    examProximityWeight: { type: Number, required: true, default: 0 },
    priority: { type: Number, required: true, default: 0 },
    subjectDifficulty: { type: Number, required: true, default: 0 },
    attendanceRisk: { type: Number, required: true, default: 0 },
    remainingEffort: { type: Number, required: true, default: 0 },
  },
  { _id: false },
);

const studyBlockSchema = new Schema<StudyBlockSubdoc>(
  {
    blockId: { type: String, required: true },
    type: { type: String, enum: ['study', 'break'], required: true },
    taskRef: { type: String, enum: ['assignment', 'revision', 'catchup'] },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject' },
    assignmentId: { type: Schema.Types.ObjectId, ref: 'Assignment' },
    examId: { type: Schema.Types.ObjectId, ref: 'Exam' },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    durationMinutes: { type: Number, required: true, min: 5, max: 300 },
    score: { type: Number, required: true, default: 0 },
    scoreBreakdown: { type: scoreBreakdownSchema },
    reason: { type: String, required: true, trim: true, maxlength: 400 },
    status: {
      type: String,
      enum: ['pending', 'done', 'missed'],
      default: 'pending',
    },
    sessionId: { type: Schema.Types.ObjectId, ref: 'StudySession' },
  },
  { _id: false },
);

const unscheduledTaskSchema = new Schema<UnscheduledTaskSubdoc>(
  {
    title: { type: String, required: true, trim: true, maxlength: 180 },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject' },
    taskRef: { type: String, enum: ['assignment', 'revision', 'catchup'] },
    assignmentId: { type: Schema.Types.ObjectId, ref: 'Assignment' },
    examId: { type: Schema.Types.ObjectId, ref: 'Exam' },
    remainingMinutes: { type: Number, required: true, min: 1 },
    score: { type: Number, required: true, default: 0 },
    reason: { type: String, required: true, trim: true, maxlength: 300 },
  },
  { _id: false },
);

const studyPlanSchema = new Schema<StudyPlanDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    availableHours: {
      type: Number,
      required: true,
      min: 0.5,
      max: 16,
    },
    mood: {
      type: String,
      enum: ['energetic', 'normal', 'tired'],
      default: 'normal',
    },
    userNote: {
      type: String,
      trim: true,
      maxlength: 400,
    },
    summary: {
      type: String,
      required: true,
      trim: true,
      maxlength: 600,
    },
    aiStatus: {
      type: String,
      enum: ['ok', 'fallback'],
      default: 'ok',
    },
    usedFallback: {
      type: Boolean,
      default: false,
    },
    blocks: {
      type: [studyBlockSchema],
      default: [],
    },
    unscheduled: {
      type: [unscheduledTaskSchema],
      default: [],
    },
    isSample: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

studyPlanSchema.index({ userId: 1, dateKey: 1 }, { unique: true });

export const StudyPlanModel = mongoose.model<StudyPlanDocument>('StudyPlan', studyPlanSchema);

export function toStudyBlockDto(block: StudyBlockSubdoc): StudyBlockDto {
  return {
    blockId: block.blockId,
    type: block.type,
    ...(block.taskRef ? { taskRef: block.taskRef } : {}),
    title: block.title,
    ...(block.subjectId ? { subjectId: block.subjectId.toString() } : {}),
    ...(block.assignmentId ? { assignmentId: block.assignmentId.toString() } : {}),
    ...(block.examId ? { examId: block.examId.toString() } : {}),
    startTime: block.startTime,
    endTime: block.endTime,
    durationMinutes: block.durationMinutes,
    score: block.score,
    ...(block.scoreBreakdown ? { scoreBreakdown: block.scoreBreakdown } : {}),
    reason: block.reason,
    status: block.status,
    ...(block.sessionId ? { sessionId: block.sessionId.toString() } : {}),
  };
}

export function toUnscheduledTaskDto(item: UnscheduledTaskSubdoc): UnscheduledTaskDto {
  return {
    title: item.title,
    ...(item.subjectId ? { subjectId: item.subjectId.toString() } : {}),
    ...(item.taskRef ? { taskRef: item.taskRef } : {}),
    ...(item.assignmentId ? { assignmentId: item.assignmentId.toString() } : {}),
    ...(item.examId ? { examId: item.examId.toString() } : {}),
    remainingMinutes: item.remainingMinutes,
    score: item.score,
    reason: item.reason,
  };
}

export function toStudyPlanDto(doc: StudyPlanDocument): StudyPlanDto {
  const aiStatus: PlanAiStatus = doc.aiStatus ?? (doc.usedFallback ? 'fallback' : 'ok');
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    dateKey: doc.dateKey,
    availableHours: doc.availableHours,
    mood: doc.mood ?? 'normal',
    ...(doc.userNote ? { userNote: doc.userNote } : {}),
    summary: doc.summary,
    aiStatus,
    usedFallback: doc.usedFallback,
    blocks: doc.blocks.map(toStudyBlockDto),
    unscheduled: (doc.unscheduled ?? []).map(toUnscheduledTaskDto),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
