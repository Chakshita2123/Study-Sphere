import mongoose, { type Document, Schema } from 'mongoose';
import type { TimetableSlotDto, TimetableSlotType } from '@shared/types/domain';

export interface TimetableDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  subjectId: mongoose.Types.ObjectId;
  dayOfWeek: 0 | 1 | 2 | 3 | 4 | 5 | 6;
  startTime: string;
  endTime: string;
  room?: string;
  type: TimetableSlotType;
  isSample?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const timetableSchema = new Schema<TimetableDocument>(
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
    dayOfWeek: {
      type: Number,
      enum: [0, 1, 2, 3, 4, 5, 6],
      required: true,
    },
    startTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    endTime: {
      type: String,
      required: true,
      match: /^([01]\d|2[0-3]):[0-5]\d$/,
    },
    room: {
      type: String,
      trim: true,
      maxlength: 60,
    },
    type: {
      type: String,
      enum: ['lecture', 'lab', 'tutorial'],
      default: 'lecture',
    },
    isSample: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

timetableSchema.index({ userId: 1, dayOfWeek: 1, startTime: 1 });

export const TimetableModel = mongoose.model<TimetableDocument>(
  'Timetable',
  timetableSchema,
);

export function toTimetableDto(doc: TimetableDocument): TimetableSlotDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    subjectId: doc.subjectId.toString(),
    dayOfWeek: doc.dayOfWeek,
    startTime: doc.startTime,
    endTime: doc.endTime,
    ...(doc.room ? { room: doc.room } : {}),
    type: doc.type ?? 'lecture',
    ...(doc.isSample ? { isSample: true } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
