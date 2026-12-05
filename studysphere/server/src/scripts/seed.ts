import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { AssignmentModel } from '../models/Assignment';
import { AttendanceModel } from '../models/Attendance';
import { ExamModel } from '../models/Exam';
import { StudyPlanModel } from '../models/StudyPlan';
import { StudySessionModel } from '../models/StudySession';
import { SubjectModel } from '../models/Subject';
import { TimetableModel } from '../models/Timetable';
import { UserModel } from '../models/User';
import { getAttendanceSummary } from '../services/attendance.service';
import { packTasksIntoBlocks } from '../services/plannerSchedule.service';
import { rankStudyTasks } from '../services/plannerScoring.service';
import { getDateKeyInTimezone, shiftDateKey } from '../utils/timezone';

const DEMO_EMAIL = 'demo@studysphere.app';
const DEMO_PASSWORD = 'Demo@1234';
const DEMO_TIMEZONE = 'Asia/Kolkata';

async function seed(): Promise<void> {
  await connectDatabase();

  const existingUser = await UserModel.findOne({ email: DEMO_EMAIL });
  if (existingUser) {
    const uid = existingUser._id;
    await Promise.all([
      AttendanceModel.deleteMany({ userId: uid }),
      AssignmentModel.deleteMany({ userId: uid }),
      TimetableModel.deleteMany({ userId: uid }),
      ExamModel.deleteMany({ userId: uid }),
      StudyPlanModel.deleteMany({ userId: uid }),
      StudySessionModel.deleteMany({ userId: uid }),
      SubjectModel.deleteMany({ userId: uid }),
      UserModel.deleteOne({ _id: uid }),
    ]);
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const user = await UserModel.create({
    name: 'Aarav Sharma',
    email: DEMO_EMAIL,
    passwordHash,
    college: 'National Institute of Technology',
    semester: 'Semester 5',
    timezone: DEMO_TIMEZONE,
    defaultAttendanceTarget: 75,
    dailyStudyTargetHours: 4,
  });

  const userId = user._id;
  const now = new Date();
  const todayKey = getDateKeyInTimezone(now, DEMO_TIMEZONE);

  const subjects = await SubjectModel.insertMany([
    {
      userId,
      name: 'Operating Systems',
      code: 'CS301',
      color: '#6366f1',
      difficulty: 5,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 5,
    },
    {
      userId,
      name: 'Database Management Systems',
      code: 'CS302',
      color: '#0ea5e9',
      difficulty: 4,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 4,
    },
    {
      userId,
      name: 'Computer Networks',
      code: 'CS303',
      color: '#10b981',
      difficulty: 4,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 4,
    },
    {
      userId,
      name: 'Probability & Statistics',
      code: 'MA301',
      color: '#f59e0b',
      difficulty: 3,
      attendanceTarget: 80,
      weeklyStudyTargetHours: 3,
    },
    {
      userId,
      name: 'Engineering Economics',
      code: 'HS301',
      color: '#ec4899',
      difficulty: 2,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 2,
    },
  ]);

  const [cs301, cs302, cs303, ma301, hs301] = subjects;
  if (!cs301 || !cs302 || !cs303 || !ma301 || !hs301) {
    throw new Error('Failed to seed subjects');
  }

  // Seed Attendance (CS301: 8/12 = 66.7%, MA301: 9/12 = 75% vs 80% target)
  const attendancePatterns: Array<{
    subjectId: typeof cs301._id;
    statuses: Array<'present' | 'absent'>;
  }> = [
    {
      subjectId: cs301._id,
      statuses: [
        'present', 'present', 'absent', 'present', 'absent', 'present',
        'absent', 'present', 'present', 'absent', 'present', 'present',
      ],
    },
    {
      subjectId: cs302._id,
      statuses: [
        'present', 'present', 'present', 'absent', 'present', 'present',
        'present', 'present', 'absent', 'present', 'present', 'present',
        'present', 'present',
      ],
    },
    {
      subjectId: cs303._id,
      statuses: [
        'present', 'present', 'absent', 'present', 'present', 'present',
        'absent', 'present', 'present', 'absent', 'present', 'present',
        'present', 'present',
      ],
    },
    {
      subjectId: ma301._id,
      statuses: [
        'present', 'absent', 'present', 'present', 'absent', 'present',
        'present', 'present', 'absent', 'present', 'present', 'present',
      ],
    },
    {
      subjectId: hs301._id,
      statuses: [
        'present', 'present', 'present', 'present', 'absent',
        'present', 'present', 'present', 'present', 'present',
      ],
    },
  ];

  const attendanceDocs = attendancePatterns.flatMap(({ subjectId, statuses }) =>
    statuses.map((status, idx) => ({
      userId,
      subjectId,
      dateKey: shiftDateKey(todayKey, -(statuses.length - idx)),
      slot: '1',
      status,
    })),
  );
  await AttendanceModel.insertMany(attendanceDocs);

  // Seed Assignments (including overdue, due tomorrow, and upcoming)
  const addDaysUtc = (days: number, hour = 18) => {
    const d = new Date(now.getTime() + days * 86_400_000);
    d.setUTCHours(hour, 29, 0, 0);
    return d;
  };

  const seededAssignments = await AssignmentModel.insertMany([
    {
      userId,
      subjectId: hs301._id,
      title: 'Cost-Benefit Case Study Report',
      description: 'Analyze break-even point for sample manufacturing unit.',
      dueDate: addDaysUtc(-1),
      priority: 'medium',
      status: 'todo',
      estimatedHours: 1,
    },
    {
      userId,
      subjectId: cs301._id,
      title: 'Banker’s Algorithm & Deadlock Lab',
      description: 'Implement safety check and resource-request simulation in C++.',
      dueDate: addDaysUtc(1),
      priority: 'high',
      status: 'in_progress',
      estimatedHours: 2,
    },
    {
      userId,
      subjectId: cs302._id,
      title: 'B+ Tree Indexing & Normalization Sheet',
      description: 'Convert schemas up to BCNF and trace B+ tree splits.',
      dueDate: addDaysUtc(2),
      priority: 'high',
      status: 'todo',
      estimatedHours: 1.5,
    },
    {
      userId,
      subjectId: cs303._id,
      title: 'Wireshark TCP Congestion Analysis',
      description: 'Capture and annotate slow-start and fast-recovery graphs.',
      dueDate: addDaysUtc(4),
      priority: 'medium',
      status: 'todo',
      estimatedHours: 1.5,
    },
    {
      userId,
      subjectId: ma301._id,
      title: 'Bayes Theorem & Distributions Problem Set',
      dueDate: addDaysUtc(6),
      priority: 'low',
      status: 'todo',
      estimatedHours: 1,
    },
    {
      userId,
      subjectId: cs302._id,
      title: 'ER Diagram Modeling Lab',
      dueDate: addDaysUtc(-4),
      priority: 'medium',
      status: 'completed',
      estimatedHours: 1,
    },
  ]);

  // Seed Exams
  const seededExams = await ExamModel.insertMany([
    {
      userId,
      subjectId: cs301._id,
      title: 'CPU Scheduling & Sync Quiz',
      date: addDaysUtc(2, 5),
      type: 'quiz',
      weightage: 15,
    },
    {
      userId,
      subjectId: cs302._id,
      title: 'DBMS Mid-Semester Exam',
      date: addDaysUtc(5, 4),
      type: 'midsem',
      weightage: 30,
    },
    {
      userId,
      subjectId: ma301._id,
      title: 'Probability & Random Variables Midsem',
      date: addDaysUtc(9, 4),
      type: 'midsem',
      weightage: 25,
    },
  ]);

  // Seed Weekly Timetable across Mon–Sun so "Today's Timetable" is always rich
  await TimetableModel.insertMany([
    { userId, subjectId: cs301._id, dayOfWeek: 1, startTime: '09:00', endTime: '10:00', room: 'LH-201' },
    { userId, subjectId: cs302._id, dayOfWeek: 1, startTime: '10:15', endTime: '11:15', room: 'LH-104' },
    { userId, subjectId: ma301._id, dayOfWeek: 1, startTime: '14:00', endTime: '15:00', room: 'AB-302' },
    { userId, subjectId: cs303._id, dayOfWeek: 2, startTime: '09:00', endTime: '10:00', room: 'CS-Lab 2' },
    { userId, subjectId: hs301._id, dayOfWeek: 2, startTime: '11:30', endTime: '12:30', room: 'LH-102' },
    { userId, subjectId: cs301._id, dayOfWeek: 3, startTime: '09:00', endTime: '10:00', room: 'LH-201' },
    { userId, subjectId: cs302._id, dayOfWeek: 3, startTime: '14:00', endTime: '16:00', room: 'DB-Lab 1' },
    { userId, subjectId: cs303._id, dayOfWeek: 4, startTime: '10:15', endTime: '11:15', room: 'LH-205' },
    { userId, subjectId: ma301._id, dayOfWeek: 4, startTime: '11:30', endTime: '12:30', room: 'AB-302' },
    { userId, subjectId: cs301._id, dayOfWeek: 5, startTime: '09:00', endTime: '11:00', room: 'OS-Lab' },
    { userId, subjectId: hs301._id, dayOfWeek: 5, startTime: '15:00', endTime: '16:00', room: 'LH-102' },
    { userId, subjectId: cs302._id, dayOfWeek: 6, startTime: '10:00', endTime: '11:30', room: 'Tutorial-2' },
    { userId, subjectId: cs301._id, dayOfWeek: 0, startTime: '11:00', endTime: '12:00', room: 'Peer Lab' },
  ]);

  // Seed Study Sessions across last 7 days
  await StudySessionModel.insertMany([
    { userId, subjectId: cs301._id, durationMinutes: 90, dateKey: shiftDateKey(todayKey, -6), source: 'manual', note: 'Process scheduling numericals' },
    { userId, subjectId: cs302._id, durationMinutes: 60, dateKey: shiftDateKey(todayKey, -5), source: 'plan', note: 'Relational algebra practice' },
    { userId, subjectId: ma301._id, durationMinutes: 75, dateKey: shiftDateKey(todayKey, -4), source: 'manual', note: 'Bayes theorem exercises' },
    { userId, subjectId: cs303._id, durationMinutes: 90, dateKey: shiftDateKey(todayKey, -3), source: 'plan', note: 'Sliding window protocols' },
    { userId, subjectId: cs301._id, durationMinutes: 60, dateKey: shiftDateKey(todayKey, -2), source: 'manual', note: 'Semaphore synchronization' },
    { userId, subjectId: cs302._id, durationMinutes: 105, dateKey: shiftDateKey(todayKey, -2), source: 'plan', note: 'SQL joins & indexing' },
    { userId, subjectId: cs301._id, durationMinutes: 120, dateKey: shiftDateKey(todayKey, -1), source: 'plan', note: 'Deadlock avoidance prep' },
    { userId, subjectId: hs301._id, durationMinutes: 45, dateKey: shiftDateKey(todayKey, -1), source: 'manual', note: 'Break-even formulas' },
    { userId, subjectId: cs302._id, durationMinutes: 60, dateKey: todayKey, source: 'manual', note: 'BCNF decomposition review' },
  ]);

  // Seed an initial Today's StudyPlan using the deterministic scorer & packer
  const attendanceSummary = await getAttendanceSummary(userId.toString());
  const ranked = rankStudyTasks({
    now,
    timeZone: DEMO_TIMEZONE,
    subjects: subjects.map((s) => ({
      id: s._id.toString(),
      name: s.name,
      code: s.code,
      difficulty: s.difficulty,
      weeklyStudyTargetHours: s.weeklyStudyTargetHours,
    })),
    attendanceSummaries: attendanceSummary.subjects,
    assignments: seededAssignments
      .filter((a) => a.status !== 'completed')
      .map((a) => ({
        id: a._id.toString(),
        subjectId: a.subjectId.toString(),
        title: a.title,
        dueDate: a.dueDate,
        priority: a.priority,
        estimatedHours: a.estimatedHours,
      })),
    exams: seededExams.map((e) => ({
      id: e._id.toString(),
      subjectId: e.subjectId.toString(),
      title: e.title,
      date: e.date,
      type: e.type,
      weightage: e.weightage,
    })),
  });

  const packed = packTasksIntoBlocks({
    rankedTasks: ranked,
    availableHours: 4,
    startMinutes: 15 * 60,
  });

  await StudyPlanModel.create({
    userId,
    dateKey: todayKey,
    availableHours: 4,
    mood: 'normal',
    userNote: 'Focus on urgent CS301 lab & upcoming quiz',
    summary:
      'Prioritized CS301 Deadlock Lab & Quiz prep alongside overdue HS301 report, balancing low attendance recovery with short recharge breaks.',
    aiStatus: 'ok',
    usedFallback: false,
    blocks: packed.blocks,
    unscheduled: packed.unscheduled,
  });

  console.log(`Seeded StudySphere demo data for ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
}

seed()
  .catch((error) => {
    console.error('Seed script failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
