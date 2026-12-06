import mongoose, { type Document, Schema } from 'mongoose';
import type {
  AssignmentDto,
  AssignmentPriority,
  AssignmentStatus,
} from '@shared/types/domain';
import { classifyAssignmentDeadline } from '../utils/assignmentDeadlines';

export interface AssignmentDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  subjectId: mongoose.Types.ObjectId;
  title: string;
  description?: string;
  dueDate: Date;
  priority: AssignmentPriority;
  status: AssignmentStatus;
  estimatedHours: number;
  completedAt?: Date;
  isSample?: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const assignmentSchema = new Schema<AssignmentDocument>(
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
      maxlength: 160,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 1000,
    },
    dueDate: {
      type: Date,
      required: true,
    },
    priority: {
      type: String,
      enum: ['low', 'medium', 'high'],
      default: 'medium',
    },
    status: {
      type: String,
      enum: ['todo', 'in_progress', 'completed'],
      default: 'todo',
    },
    estimatedHours: {
      type: Number,
      min: 0.25,
      max: 100,
      default: 1,
    },
    completedAt: {
      type: Date,
    },
    isSample: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true },
);

assignmentSchema.index({ userId: 1, dueDate: 1 });
assignmentSchema.index({ userId: 1, status: 1, priority: 1 });

export const AssignmentModel = mongoose.model<AssignmentDocument>(
  'Assignment',
  assignmentSchema,
);

export function toAssignmentDto(
  doc: Pick<
    AssignmentDocument,
    | '_id'
    | 'userId'
    | 'subjectId'
    | 'title'
    | 'description'
    | 'dueDate'
    | 'priority'
    | 'status'
    | 'estimatedHours'
    | 'completedAt'
    | 'isSample'
    | 'createdAt'
    | 'updatedAt'
  >,
  now = new Date(),
  timeZone = 'Asia/Kolkata',
): AssignmentDto {
  const { isOverdue, deadlineStatus } = classifyAssignmentDeadline(
    doc.dueDate,
    doc.status,
    now,
    timeZone,
  );
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    subjectId: doc.subjectId.toString(),
    title: doc.title,
    ...(doc.description ? { description: doc.description } : {}),
    dueDate: doc.dueDate.toISOString(),
    priority: doc.priority,
    status: doc.status,
    estimatedHours: doc.estimatedHours,
    isOverdue,
    deadlineStatus,
    ...(doc.completedAt ? { completedAt: doc.completedAt.toISOString() } : {}),
    ...(doc.isSample ? { isSample: true } : {}),
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
