import mongoose, { type Document, Schema } from 'mongoose';
import type { StudySessionDto } from '@shared/types/domain';

export interface StudySessionDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  subjectId: mongoose.Types.ObjectId;
  startedAt: Date;
  durationMinutes: number;
  dateKey: string;
  source: 'manual' | 'plan';
  planBlockId?: string;
  note?: string;
  isSample?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const studySessionSchema = new Schema<StudySessionDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    subjectId: {
      type: Schema.Types.ObjectId,
      ref: 'Subject',
      required: true,
      index: true,
    },
    startedAt: {
      type: Date,
      default: () => new Date(),
    },
    durationMinutes: {
      type: Number,
      required: true,
      min: 5,
      max: 720,
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    source: {
      type: String,
      enum: ['manual', 'plan'],
      default: 'manual',
    },
    planBlockId: {
      type: String,
      trim: true,
      maxlength: 120,
    },
    note: {
      type: String,
      trim: true,
      maxlength: 200,
    },
    isSample: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

studySessionSchema.index({ userId: 1, dateKey: -1 });
studySessionSchema.index({ userId: 1, subjectId: 1, dateKey: -1 });

export const StudySessionModel = mongoose.model<StudySessionDocument>(
  'StudySession',
  studySessionSchema,
);

export function toStudySessionDto(doc: StudySessionDocument): StudySessionDto {
  const startedAt = doc.startedAt ?? doc.createdAt;
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    subjectId: doc.subjectId.toString(),
    startedAt: startedAt.toISOString(),
    durationMinutes: doc.durationMinutes,
    dateKey: doc.dateKey,
    source: doc.source,
    ...(doc.planBlockId ? { planBlockId: doc.planBlockId } : {}),
    ...(doc.note ? { note: doc.note } : {}),
    ...(doc.isSample ? { isSample: true } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
