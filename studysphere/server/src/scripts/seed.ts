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
import { generateSampleDataForUser } from '../services/sampleData.service';
import { getDateKeyInTimezone } from '../utils/timezone';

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
    onboardingCompleted: true,
  });

  const todayKey = getDateKeyInTimezone(new Date(), DEMO_TIMEZONE);
  const summary = await generateSampleDataForUser(user._id, {
    timeZone: DEMO_TIMEZONE,
    isSample: false,
  });

  // Intentionally do NOT seed today's StudyPlan so Plan My Day demos fresh live generation

  console.log('------------------------------------------------------------');
  console.log('StudySphere Demo Seed Complete');
  console.log('------------------------------------------------------------');
  console.log(`Student:     ${user.name} (${user.college}, ${user.semester})`);
  console.log(`Credentials: ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  console.log(`Timezone:    ${DEMO_TIMEZONE} (today = ${todayKey})`);
  console.log(`Subjects:    ${summary.counts.subjects} (CS201 ~88%, CS301 ~76%, CS302 ~68%, CS304 ~84%, MA201 ~85%)`);
  console.log(`Attendance:  ${summary.counts.attendanceRecords} records over last 6 weeks`);
  console.log(`Timetable:   ${summary.counts.timetableSlots} Mon-Sat class & lab slots`);
  console.log(`Assignments: ${summary.counts.assignments} (overdue, due today, this week, later, completed)`);
  console.log(`Exams:       ${summary.counts.exams} (quiz +4d, midsem +12d, endsem +35d)`);
  console.log(`Sessions:    ${summary.counts.studySessions} across 14 days (5-day streak)`);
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
