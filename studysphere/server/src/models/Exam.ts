import mongoose, { type Document, Schema } from 'mongoose';
import type { ExamDto, ExamType } from '@shared/types/domain';

export interface ExamDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  subjectId: mongoose.Types.ObjectId;
  title: string;
  date: Date;
  startTime?: string;
  type: ExamType;
  weightage?: number;
  isSample?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const examSchema = new Schema<ExamDocument>(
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
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 120,
    },
    date: {
      type: Date,
      required: true,
    },
    startTime: {
      type: String,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    type: {
      type: String,
      enum: ['quiz', 'midsem', 'endsem'],
      required: true,
    },
    weightage: {
      type: Number,
      min: 0,
      max: 100,
    },
    isSample: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

examSchema.index({ userId: 1, date: 1 });

export const ExamModel = mongoose.model<ExamDocument>('Exam', examSchema);

export function toExamDto(doc: ExamDocument): ExamDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    subjectId: doc.subjectId.toString(),
    title: doc.title,
    date: doc.date.toISOString(),
    ...(doc.startTime ? { startTime: doc.startTime } : {}),
    type: doc.type,
    ...(doc.weightage !== undefined ? { weightage: doc.weightage } : {}),
    ...(doc.isSample ? { isSample: true } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
