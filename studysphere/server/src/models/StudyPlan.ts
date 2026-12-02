import mongoose, { type Document, Schema } from 'mongoose';
import type {
  StudyBlockDto,
  StudyBlockStatus,
  StudyBlockType,
  StudyPlanDto,
} from '@shared/types/domain';

export interface StudyBlockSubdoc {
  blockId: string;
  type: StudyBlockType;
  title: string;
  subjectId?: mongoose.Types.ObjectId;
  assignmentId?: mongoose.Types.ObjectId;
  examId?: mongoose.Types.ObjectId;
  startTime: string;
  endTime: string;
  durationMinutes: number;
  score: number;
  reason: string;
  status: StudyBlockStatus;
  sessionId?: mongoose.Types.ObjectId;
}

export interface StudyPlanDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  dateKey: string;
  availableHours: number;
  userNote?: string;
  summary: string;
  usedFallback: boolean;
  blocks: StudyBlockSubdoc[];
  createdAt: Date;
  updatedAt: Date;
}

const studyBlockSchema = new Schema<StudyBlockSubdoc>(
  {
    blockId: { type: String, required: true },
    type: { type: String, enum: ['study', 'break'], required: true },
    title: { type: String, required: true, trim: true, maxlength: 180 },
    subjectId: { type: Schema.Types.ObjectId, ref: 'Subject' },
    assignmentId: { type: Schema.Types.ObjectId, ref: 'Assignment' },
    examId: { type: Schema.Types.ObjectId, ref: 'Exam' },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    durationMinutes: { type: Number, required: true, min: 5, max: 300 },
    score: { type: Number, required: true, default: 0 },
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
    usedFallback: {
      type: Boolean,
      default: false,
    },
    blocks: {
      type: [studyBlockSchema],
      default: [],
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
    title: block.title,
    ...(block.subjectId ? { subjectId: block.subjectId.toString() } : {}),
    ...(block.assignmentId ? { assignmentId: block.assignmentId.toString() } : {}),
    ...(block.examId ? { examId: block.examId.toString() } : {}),
    startTime: block.startTime,
    endTime: block.endTime,
    durationMinutes: block.durationMinutes,
    score: block.score,
    reason: block.reason,
    status: block.status,
    ...(block.sessionId ? { sessionId: block.sessionId.toString() } : {}),
  };
}

export function toStudyPlanDto(doc: StudyPlanDocument): StudyPlanDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    dateKey: doc.dateKey,
    availableHours: doc.availableHours,
    ...(doc.userNote ? { userNote: doc.userNote } : {}),
    summary: doc.summary,
    usedFallback: doc.usedFallback,
    blocks: doc.blocks.map(toStudyBlockDto),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
