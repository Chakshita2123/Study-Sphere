import mongoose, { type Document, Schema } from 'mongoose';
import type { SubjectDto } from '@shared/types/domain';

export interface SubjectDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  name: string;
  code: string;
  color: string;
  difficulty: 1 | 2 | 3 | 4 | 5;
  attendanceTarget: number;
  weeklyStudyTargetHours: number;
  isSample?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const subjectSchema = new Schema<SubjectDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 80,
    },
    code: {
      type: String,
      required: true,
      trim: true,
      uppercase: true,
      minlength: 1,
      maxlength: 20,
    },
    color: {
      type: String,
      default: '#6366f1',
      match: /^#[0-9A-Fa-f]{6}$/,
    },
    difficulty: {
      type: Number,
      enum: [1, 2, 3, 4, 5],
      default: 3,
    },
    attendanceTarget: {
      type: Number,
      min: 1,
      max: 100,
      default: 75,
    },
    weeklyStudyTargetHours: {
      type: Number,
      min: 0.5,
      max: 40,
      default: 4,
    },
    isSample: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

subjectSchema.index({ userId: 1, code: 1 }, { unique: true });

export const SubjectModel = mongoose.model<SubjectDocument>('Subject', subjectSchema);

export function toSubjectDto(doc: SubjectDocument): SubjectDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    name: doc.name,
    code: doc.code,
    color: doc.color,
    difficulty: doc.difficulty,
    attendanceTarget: doc.attendanceTarget,
    weeklyStudyTargetHours: doc.weeklyStudyTargetHours,
    ...(doc.isSample ? { isSample: true } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
