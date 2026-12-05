import bcrypt from 'bcryptjs';
import { connectDatabase, disconnectDatabase } from '../config/db';
import { AssignmentModel } from '../models/Assignment';
import { AttendanceModel } from '../models/Attendance';
import { ExamModel } from '../models/Exam';
import { NoteModel } from '../models/Note';
import { StudyPlanModel } from '../models/StudyPlan';
import { StudySessionModel } from '../models/StudySession';
import { SubjectModel } from '../models/Subject';
import { TimetableModel } from '../models/Timetable';
import { UserModel } from '../models/User';
import { getDateKeyInTimezone, shiftDateKey } from '../utils/timezone';

const DEMO_EMAIL = 'demo@studysphere.app';
const DEMO_PASSWORD = 'Demo@1234';
const DEMO_TIMEZONE = 'Asia/Kolkata';

async function seed(): Promise<void> {
  await connectDatabase();

  // Idempotent cleanup: wipe only the demo user's records, never touching other users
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
      NoteModel.deleteMany({ userId: uid }),
      SubjectModel.deleteMany({ userId: uid }),
      UserModel.deleteOne({ _id: uid }),
    ]);
  }

  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const user = await UserModel.create({
    name: 'Chakshita',
    email: DEMO_EMAIL,
    passwordHash,
    college: 'Chitkara University',
    semester: 'Semester 5',
    timezone: DEMO_TIMEZONE,
    defaultAttendanceTarget: 75,
    dailyStudyTargetHours: 4,
  });

  const userId = user._id;
  const now = new Date();
  const todayKey = getDateKeyInTimezone(now, DEMO_TIMEZONE);

  // 1. 5 Subjects with distinct difficulty levels and attendance targets
  const subjects = await SubjectModel.insertMany([
    {
      userId,
      name: 'Data Structures',
      code: 'CS201',
      color: '#4F46E5',
      difficulty: 4,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 5,
    },
    {
      userId,
      name: 'Database Management Systems',
      code: 'CS301',
      color: '#0EA5E9',
      difficulty: 4,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 4.5,
    },
    {
      userId,
      name: 'Computer Networks',
      code: 'CS302',
      color: '#14B8A6',
      difficulty: 4,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 4,
    },
    {
      userId,
      name: 'Artificial Intelligence',
      code: 'CS304',
      color: '#8B5CF6',
      difficulty: 5,
      attendanceTarget: 75,
      weeklyStudyTargetHours: 4,
    },
    {
      userId,
      name: 'Mathematics-III',
      code: 'MA201',
      color: '#F59E0B',
      difficulty: 3,
      attendanceTarget: 80,
      weeklyStudyTargetHours: 3.5,
    },
  ]);

  const [ds, dbms, cn, ai, math3] = subjects;
  if (!ds || !dbms || !cn || !ai || !math3) {
    throw new Error('Failed to seed subjects');
  }

  // 2. 6 weeks of attendance history telling a clear story:
  // - Data Structures: 22/25 = 88% (safe, can miss 4)
  // - DBMS:            19/25 = 76% (borderline vs 75%, can miss 0)
  // - Comp Networks:   17/25 = 68% (danger vs 75%, must attend next 6)
  // - AI:              21/25 = 84% (safe vs 75%, can miss 3)
  // - Math-III:        17/20 = 85% (safe vs 80%, can miss 1)
  function buildStatuses(presentCount: number, absentCount: number): Array<'present' | 'absent'> {
    const total = presentCount + absentCount;
    const list: Array<'present' | 'absent'> = [];
    let pLeft = presentCount;
    let aLeft = absentCount;
    for (let i = 0; i < total; i += 1) {
      const targetRatio = pLeft / (pLeft + aLeft);
      if (aLeft === 0 || (pLeft > 0 && (i % 4 !== 2 || targetRatio > 0.85))) {
        list.push('present');
        pLeft -= 1;
      } else {
        list.push('absent');
        aLeft -= 1;
      }
    }
    return list;
  }

  const attendanceConfigs = [
    { subjectId: ds._id, statuses: buildStatuses(22, 3), dayStep: 1 },
    { subjectId: dbms._id, statuses: buildStatuses(19, 6), dayStep: 1 },
    { subjectId: cn._id, statuses: buildStatuses(17, 8), dayStep: 1 },
    { subjectId: ai._id, statuses: buildStatuses(21, 4), dayStep: 1 },
    { subjectId: math3._id, statuses: buildStatuses(17, 3), dayStep: 2 },
  ];

  const attendanceDocs = attendanceConfigs.flatMap(({ subjectId, statuses, dayStep }, subjIdx) => {
    const startOffset = -42 + subjIdx; // spread across the past 6 weeks
    return statuses.map((status, idx) => ({
      userId,
      subjectId,
      dateKey: shiftDateKey(todayKey, Math.min(-1, startOffset + idx * dayStep)),
      slot: String((idx % 2) + 1),
      status,
    }));
  });

  // Deduplicate by (subjectId, dateKey, slot) in case step clamps to -1
  const seenAttendance = new Set<string>();
  const uniqueAttendanceDocs = attendanceDocs.filter((doc) => {
    const key = `${doc.subjectId.toString()}|${doc.dateKey}|${doc.slot}`;
    if (seenAttendance.has(key)) return false;
    seenAttendance.add(key);
    return true;
  });
  await AttendanceModel.insertMany(uniqueAttendanceDocs);

  // 3. Weekly Timetable (Mon-Sat, lectures + labs, zero overlaps)
  const timetableSlots = [
    // Monday (1)
    { userId, subjectId: ds._id, dayOfWeek: 1, startTime: '09:00', endTime: '10:00', room: 'Turing-101', type: 'lecture' },
    { userId, subjectId: dbms._id, dayOfWeek: 1, startTime: '10:15', endTime: '11:15', room: 'Newton-204', type: 'lecture' },
    { userId, subjectId: ai._id, dayOfWeek: 1, startTime: '14:00', endTime: '16:00', room: 'AI-Lab 2', type: 'lab' },
    // Tuesday (2)
    { userId, subjectId: cn._id, dayOfWeek: 2, startTime: '09:00', endTime: '10:00', room: 'Turing-202', type: 'lecture' },
    { userId, subjectId: math3._id, dayOfWeek: 2, startTime: '11:00', endTime: '12:00', room: 'Euler-105', type: 'tutorial' },
    { userId, subjectId: dbms._id, dayOfWeek: 2, startTime: '14:30', endTime: '16:30', room: 'DB-Lab 1', type: 'lab' },
    // Wednesday (3)
    { userId, subjectId: ai._id, dayOfWeek: 3, startTime: '09:30', endTime: '10:30', room: 'Turing-101', type: 'lecture' },
    { userId, subjectId: ds._id, dayOfWeek: 3, startTime: '11:00', endTime: '13:00', room: 'DSA-Lab 3', type: 'lab' },
    { userId, subjectId: math3._id, dayOfWeek: 3, startTime: '15:00', endTime: '16:00', room: 'Euler-105', type: 'lecture' },
    // Thursday (4)
    { userId, subjectId: cn._id, dayOfWeek: 4, startTime: '09:00', endTime: '11:00', room: 'Net-Lab 1', type: 'lab' },
    { userId, subjectId: dbms._id, dayOfWeek: 4, startTime: '11:30', endTime: '12:30', room: 'Newton-204', type: 'lecture' },
    { userId, subjectId: ai._id, dayOfWeek: 4, startTime: '14:00', endTime: '15:00', room: 'Turing-101', type: 'lecture' },
    // Friday (5)
    { userId, subjectId: math3._id, dayOfWeek: 5, startTime: '09:00', endTime: '10:00', room: 'Euler-105', type: 'lecture' },
    { userId, subjectId: ds._id, dayOfWeek: 5, startTime: '10:15', endTime: '11:15', room: 'Turing-101', type: 'lecture' },
    { userId, subjectId: cn._id, dayOfWeek: 5, startTime: '13:30', endTime: '14:30', room: 'Turing-202', type: 'lecture' },
    // Saturday (6)
    { userId, subjectId: ds._id, dayOfWeek: 6, startTime: '10:00', endTime: '11:00', room: 'Tutorial-A', type: 'tutorial' },
    { userId, subjectId: dbms._id, dayOfWeek: 6, startTime: '11:15', endTime: '12:15', room: 'Tutorial-B', type: 'tutorial' },
  ];
  await TimetableModel.insertMany(timetableSlots);

  // Helper: create a UTC Date matching YYYY-MM-DD at a given IST HH:mm
  const istDate = (offsetDays: number, hh = 23, mm = 59) => {
    const targetKey = shiftDateKey(todayKey, offsetDays);
    const [y = 2026, m = 1, d = 1] = targetKey.split('-').map(Number);
    // IST is UTC+05:30
    return new Date(Date.UTC(y, m - 1, d, hh - 5, mm - 30, 0, 0));
  };

  // 4. 9 Assignments: 1 overdue, 1 due today, 4 due this week, 2 later, 1 completed
  const assignments = await AssignmentModel.insertMany([
    {
      userId,
      subjectId: cn._id,
      title: 'TCP Reno Congestion Window Lab Report',
      description: 'Plot cwnd vs RTT from ns-3 trace and analyze fast recovery.',
      dueDate: istDate(-1, 23, 59), // Overdue
      priority: 'high',
      status: 'in_progress',
      estimatedHours: 1.5,
    },
    {
      userId,
      subjectId: dbms._id,
      title: 'B+ Tree Insertion & Deletion Worksheet',
      description: 'Trace order-4 B+ tree splits and merges for 12 keys.',
      dueDate: istDate(0, 23, 59), // Due today
      priority: 'high',
      status: 'todo',
      estimatedHours: 1.5,
    },
    {
      userId,
      subjectId: ai._id,
      title: 'A* Heuristic Search Implementation',
      description: 'Compare Manhattan and Misplaced Tiles heuristics on 8-puzzle.',
      dueDate: istDate(1, 23, 59), // Tomorrow
      priority: 'high',
      status: 'in_progress',
      estimatedHours: 2.5, // Splits >2h into <=90m chunks in Plan My Day
    },
    {
      userId,
      subjectId: ds._id,
      title: 'AVL & Red-Black Tree Rotations Set',
      description: 'Balance proof + dry run on insertion sequence.',
      dueDate: istDate(3, 18, 0),
      priority: 'medium',
      status: 'todo',
      estimatedHours: 2,
    },
    {
      userId,
      subjectId: math3._id,
      title: 'Laplace Transforms Problem Sheet 4',
      description: 'Solve inverse Laplace and ODE initial value problems.',
      dueDate: istDate(5, 18, 0),
      priority: 'medium',
      status: 'todo',
      estimatedHours: 1.5,
    },
    {
      userId,
      subjectId: cn._id,
      title: 'Subnetting & CIDR Routing Table Design',
      description: 'Design VLSM subnets for a 4-department campus topology.',
      dueDate: istDate(6, 23, 59),
      priority: 'medium',
      status: 'todo',
      estimatedHours: 1,
    },
    {
      userId,
      subjectId: ai._id,
      title: 'Minimax & Alpha-Beta Pruning Trace',
      description: 'Annotate pruned branches on depth-4 game tree.',
      dueDate: istDate(10, 23, 59),
      priority: 'low',
      status: 'todo',
      estimatedHours: 1,
    },
    {
      userId,
      subjectId: dbms._id,
      title: 'Conflict Serializability & 2PL Case Study',
      description: 'Draw precedence graphs for 6 interleaved schedules.',
      dueDate: istDate(14, 23, 59),
      priority: 'low',
      status: 'todo',
      estimatedHours: 1,
    },
    {
      userId,
      subjectId: ds._id,
      title: 'Dijkstra & Bellman-Ford Lab',
      description: 'Completed shortest-path benchmark in C++.',
      dueDate: istDate(-3, 23, 59),
      priority: 'medium',
      status: 'completed',
      estimatedHours: 1.5,
      completedAt: istDate(-3, 19, 0),
    },
  ]);

  // 5. 3 Exams: quiz (~4d), mid-sem (~12d), end-sem (~35d)
  const exams = await ExamModel.insertMany([
    {
      userId,
      subjectId: cn._id,
      title: 'Network Layer & Routing Quiz',
      date: istDate(4, 10, 0),
      startTime: '10:00',
      type: 'quiz',
      weightage: 15,
    },
    {
      userId,
      subjectId: dbms._id,
      title: 'DBMS Mid-Semester Exam',
      date: istDate(12, 9, 30),
      startTime: '09:30',
      type: 'midsem',
      weightage: 30,
    },
    {
      userId,
      subjectId: ai._id,
      title: 'Artificial Intelligence End-Semester Exam',
      date: istDate(35, 9, 30),
      startTime: '09:30',
      type: 'endsem',
      weightage: 50,
    },
  ]);

  // 6. 2 weeks of study sessions (uneven pattern, 5-day active streak: days -4..0)
  const sessions = await StudySessionModel.insertMany([
    // Older week (-13 to -6) with gaps
    {
      userId,
      subjectId: ds._id,
      startedAt: istDate(-13, 19, 0),
      durationMinutes: 90,
      dateKey: shiftDateKey(todayKey, -13),
      source: 'manual',
      note: 'Trees & recursion drills',
    },
    {
      userId,
      subjectId: math3._id,
      startedAt: istDate(-12, 20, 0),
      durationMinutes: 60,
      dateKey: shiftDateKey(todayKey, -12),
      source: 'manual',
      note: 'Fourier series practice',
    },
    {
      userId,
      subjectId: dbms._id,
      startedAt: istDate(-10, 18, 30),
      durationMinutes: 105,
      dateKey: shiftDateKey(todayKey, -10),
      source: 'plan',
      note: 'BCNF & FD closure proofs',
    },
    {
      userId,
      subjectId: ai._id,
      startedAt: istDate(-8, 21, 0),
      durationMinutes: 75,
      dateKey: shiftDateKey(todayKey, -8),
      source: 'manual',
      note: 'Uninformed vs informed search',
    },
    {
      userId,
      subjectId: cn._id,
      startedAt: istDate(-7, 17, 30),
      durationMinutes: 50,
      dateKey: shiftDateKey(todayKey, -7),
      source: 'plan',
      note: 'Sliding window numericals',
    },
    // Gap on -6 and -5 so streak starts cleanly at -4 -> 0 (5-day streak)
    {
      userId,
      subjectId: ds._id,
      startedAt: istDate(-4, 18, 0),
      durationMinutes: 90,
      dateKey: shiftDateKey(todayKey, -4),
      source: 'plan',
      note: 'Graph traversal implementations',
    },
    {
      userId,
      subjectId: dbms._id,
      startedAt: istDate(-3, 19, 30),
      durationMinutes: 60,
      dateKey: shiftDateKey(todayKey, -3),
      source: 'manual',
      note: 'SQL nested queries & joins',
    },
    {
      userId,
      subjectId: cn._id,
      startedAt: istDate(-2, 16, 0),
      durationMinutes: 120,
      dateKey: shiftDateKey(todayKey, -2),
      source: 'plan',
      note: 'TCP congestion control trace',
    },
    {
      userId,
      subjectId: ai._id,
      startedAt: istDate(-2, 20, 0),
      durationMinutes: 45,
      dateKey: shiftDateKey(todayKey, -2),
      source: 'manual',
      note: 'A* admissibility proof',
    },
    {
      userId,
      subjectId: math3._id,
      startedAt: istDate(-1, 18, 15),
      durationMinutes: 75,
      dateKey: shiftDateKey(todayKey, -1),
      source: 'plan',
      note: 'Laplace transform properties',
    },
    {
      userId,
      subjectId: ds._id,
      startedAt: istDate(0, 8, 30),
      durationMinutes: 45,
      dateKey: todayKey,
      source: 'manual',
      note: 'Morning heap & priority queue warmup',
    },
  ]);

  // Intentionally do NOT seed today's StudyPlan so Plan My Day demos fresh live generation

  console.log('------------------------------------------------------------');
  console.log('StudySphere Demo Seed Complete');
  console.log('------------------------------------------------------------');
  console.log(`Student:     ${user.name} (${user.college}, ${user.semester})`);
  console.log(`Credentials: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  console.log(`Timezone:    ${DEMO_TIMEZONE} (today = ${todayKey})`);
  console.log(`Subjects:    ${subjects.length} (CS201 ~88%, CS301 ~76%, CS302 ~68%, CS304 ~84%, MA201 ~85%)`);
  console.log(`Attendance:  ${uniqueAttendanceDocs.length} records over last 6 weeks`);
  console.log(`Timetable:   ${timetableSlots.length} Mon-Sat class & lab slots`);
  console.log(`Assignments: ${assignments.length} (overdue, due today, this week, later, completed)`);
  console.log(`Exams:       ${exams.length} (quiz +4d, midsem +12d, endsem +35d)`);
  console.log(`Sessions:    ${sessions.length} across 14 days (5-day streak)`);
  console.log("Today's Plan: Not seeded (ready for live Plan My Day demo)");
  console.log('------------------------------------------------------------');
}

seed()
  .catch((error) => {
    console.error('Seed script failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await disconnectDatabase();
  });
