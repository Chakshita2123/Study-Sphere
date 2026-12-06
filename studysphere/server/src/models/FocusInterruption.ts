import mongoose, { type Document, Schema } from 'mongoose';

export type FocusInterruptionReason = 'reset' | 'skipped' | 'cancelled';

export interface FocusInterruptionDocument extends Document {
  _id: mongoose.Types.ObjectId;
  userId: mongoose.Types.ObjectId;
  subjectId?: mongoose.Types.ObjectId;
  dateKey: string;
  elapsedMinutes: number;
  reason: FocusInterruptionReason;
  clientRoundId: string;
  createdAt: Date;
  updatedAt: Date;
}

const focusInterruptionSchema = new Schema<FocusInterruptionDocument>(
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
      required: false,
    },
    dateKey: {
      type: String,
      required: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    elapsedMinutes: {
      type: Number,
      required: true,
      min: 0,
      max: 720,
    },
    reason: {
      type: String,
      enum: ['reset', 'skipped', 'cancelled'],
      required: true,
    },
    clientRoundId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
  },
  { timestamps: true },
);

focusInterruptionSchema.index({ userId: 1, clientRoundId: 1 }, { unique: true });
focusInterruptionSchema.index({ userId: 1, dateKey: -1 });

export const FocusInterruptionModel = mongoose.model<FocusInterruptionDocument>(
  'FocusInterruption',
  focusInterruptionSchema,
);
