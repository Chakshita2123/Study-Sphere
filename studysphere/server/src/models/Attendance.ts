import mongoose, { type Document, Schema } from 'mongoose';
import type { AttendanceRecordDto, AttendanceStatus } from '@shared/types/domain';

export interface AttendanceDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  subjectId: mongoose.Types.ObjectId;
  dateKey: string;
  slot: string;
  status: AttendanceStatus;
  note?: string;
  isSample?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const attendanceSchema = new Schema<AttendanceDocument>(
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
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    slot: {
      type: String,
      required: true,
      trim: true,
      maxlength: 30,
      default: '1',
    },
    status: {
      type: String,
      enum: ['present', 'absent', 'cancelled'],
      required: true,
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

attendanceSchema.index(
  { userId: 1, subjectId: 1, dateKey: 1, slot: 1 },
  { unique: true },
);
attendanceSchema.index({ userId: 1, dateKey: -1 });

export const AttendanceModel = mongoose.model<AttendanceDocument>('Attendance', attendanceSchema);

export function toAttendanceDto(doc: AttendanceDocument): AttendanceRecordDto {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    subjectId: doc.subjectId.toString(),
    dateKey: doc.dateKey,
    slot: doc.slot,
    status: doc.status,
    ...(doc.note ? { note: doc.note } : {}),
    ...(doc.isSample ? { isSample: true } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
