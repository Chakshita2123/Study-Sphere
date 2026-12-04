import type { TimetableSlotDto } from '@shared/types/domain';
import { SubjectModel } from '../models/Subject';
import { TimetableModel, toTimetableDto } from '../models/Timetable';
import { ApiError } from '../utils/ApiError';
import { findOverlappingSlot } from '../utils/timetableHelpers';
import { getDayOfWeekInTimezone } from '../utils/timezone';
import type {
  CreateTimetableSlotInput,
  ListTimetableQuery,
  UpdateTimetableSlotInput,
} from '../validators/timetable.validator';

export async function listTimetableSlots(
  userId: string,
  query: ListTimetableQuery,
): Promise<TimetableSlotDto[]> {
  const filter: Record<string, unknown> = { userId };
  if (query.dayOfWeek !== undefined) {
    filter.dayOfWeek = query.dayOfWeek;
  }

  const slots = await TimetableModel.find(filter).sort({ dayOfWeek: 1, startTime: 1 });
  return slots.map(toTimetableDto);
}

export async function getTodayTimetable(
  userId: string,
  timeZone = 'Asia/Kolkata',
  now = new Date(),
): Promise<TimetableSlotDto[]> {
  const todayDow = getDayOfWeekInTimezone(now, timeZone);
  const slots = await TimetableModel.find({ userId, dayOfWeek: todayDow }).sort({ startTime: 1 });
  return slots.map(toTimetableDto);
}

export async function createTimetableSlot(
  userId: string,
  input: CreateTimetableSlotInput,
): Promise<TimetableSlotDto> {
  const subjectExists = await SubjectModel.exists({ _id: input.subjectId, userId });
  if (!subjectExists) {
    throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
  }

  const sameDaySlots = await TimetableModel.find({ userId, dayOfWeek: input.dayOfWeek })
    .select('startTime endTime')
    .lean();
  const overlap = findOverlappingSlot(sameDaySlots, input.startTime, input.endTime);
  if (overlap) {
    throw ApiError.conflict(
      `Class overlaps with an existing ${overlap.startTime}–${overlap.endTime} slot on this day`,
      'TIMETABLE_OVERLAP',
    );
  }

  const slot = await TimetableModel.create({
    userId,
    subjectId: input.subjectId,
    dayOfWeek: input.dayOfWeek,
    startTime: input.startTime,
    endTime: input.endTime,
    room: input.room,
    type: input.type,
  });

  return toTimetableDto(slot);
}

export async function updateTimetableSlot(
  userId: string,
  slotId: string,
  input: UpdateTimetableSlotInput,
): Promise<TimetableSlotDto> {
  const existing = await TimetableModel.findOne({ _id: slotId, userId });
  if (!existing) {
    throw ApiError.notFound('Timetable slot not found', 'TIMETABLE_SLOT_NOT_FOUND');
  }

  if (input.subjectId) {
    const subjectExists = await SubjectModel.exists({ _id: input.subjectId, userId });
    if (!subjectExists) {
      throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
    }
  }

  const nextDay = input.dayOfWeek ?? existing.dayOfWeek;
  const nextStart = input.startTime ?? existing.startTime;
  const nextEnd = input.endTime ?? existing.endTime;
  if (nextEnd <= nextStart) {
    throw ApiError.badRequest('End time must be after start time', [
      { field: 'endTime', message: 'End time must be after start time' },
    ]);
  }

  const sameDaySlots = await TimetableModel.find({ userId, dayOfWeek: nextDay })
    .select('startTime endTime')
    .lean();
  const overlap = findOverlappingSlot(sameDaySlots, nextStart, nextEnd, existing._id.toString());
  if (overlap) {
    throw ApiError.conflict(
      `Class overlaps with an existing ${overlap.startTime}–${overlap.endTime} slot on this day`,
      'TIMETABLE_OVERLAP',
    );
  }

  Object.assign(existing, input);
  await existing.save();

  return toTimetableDto(existing);
}

export async function deleteTimetableSlot(
  userId: string,
  slotId: string,
): Promise<{ deleted: true }> {
  const deleted = await TimetableModel.findOneAndDelete({ _id: slotId, userId });
  if (!deleted) {
    throw ApiError.notFound('Timetable slot not found', 'TIMETABLE_SLOT_NOT_FOUND');
  }
  return { deleted: true };
}
