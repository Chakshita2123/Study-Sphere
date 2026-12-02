import mongoose, { type Document, Schema } from 'mongoose';
import type { StudySessionDto } from '@shared/types/domain';

export interface StudySessionDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  subjectId: mongoose.Types.ObjectId;
  durationMinutes: number;
  dateKey: string;
  source: 'manual' | 'plan';
  note?: string;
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
    note: {
      type: String,
      trim: true,
      maxlength: 200,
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
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    subjectId: doc.subjectId.toString(),
    durationMinutes: doc.durationMinutes,
    dateKey: doc.dateKey,
    source: doc.source,
    ...(doc.note ? { note: doc.note } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
