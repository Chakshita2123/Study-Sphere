import type { TimetableSlotDto } from '@shared/types/domain';
import { SubjectModel } from '../models/Subject';
import { TimetableModel, toTimetableDto } from '../models/Timetable';
import { ApiError } from '../utils/ApiError';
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

export async function createTimetableSlot(
  userId: string,
  input: CreateTimetableSlotInput,
): Promise<TimetableSlotDto> {
  const subjectExists = await SubjectModel.exists({ _id: input.subjectId, userId });
  if (!subjectExists) {
    throw ApiError.notFound('Subject not found', 'SUBJECT_NOT_FOUND');
  }

  const slot = await TimetableModel.create({
    userId,
    subjectId: input.subjectId,
    dayOfWeek: input.dayOfWeek,
    startTime: input.startTime,
    endTime: input.endTime,
    room: input.room,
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

  const nextStart = input.startTime ?? existing.startTime;
  const nextEnd = input.endTime ?? existing.endTime;
  if (nextEnd <= nextStart) {
    throw ApiError.badRequest('End time must be after start time', [
      { field: 'endTime', message: 'End time must be after start time' },
    ]);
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
