import mongoose, { type Document, Schema } from 'mongoose';
import type { UserProfile } from '@shared/types/domain';
import { env, isValidTimeZone } from '../config/env';

export interface UserDocument extends Document {
  _id: mongoose.Types.ObjectId;
  name: string;
  email: string;
  passwordHash: string;
  college: string;
  semester: string;
  timezone: string;
  defaultAttendanceTarget: number;
  dailyStudyTargetHours: number;
  createdAt: Date;
  updatedAt: Date;
}

const userSchema = new Schema<UserDocument>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    college: {
      type: String,
      trim: true,
      maxlength: 120,
      default: '',
    },
    semester: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    timezone: {
      type: String,
      default: () => env.DEFAULT_TIMEZONE,
      validate: {
        validator: isValidTimeZone,
        message: 'Invalid IANA timezone',
      },
    },
    defaultAttendanceTarget: {
      type: Number,
      min: 1,
      max: 100,
      default: 75,
    },
    dailyStudyTargetHours: {
      type: Number,
      min: 0.5,
      max: 16,
      default: 4,
    },
  },
  {
    timestamps: true,
  },
);

export const UserModel = mongoose.model<UserDocument>('User', userSchema);

export function toUserProfile(doc: UserDocument): UserProfile {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    college: doc.college,
    semester: doc.semester,
    timezone: doc.timezone,
    defaultAttendanceTarget: doc.defaultAttendanceTarget,
    dailyStudyTargetHours: doc.dailyStudyTargetHours,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}
