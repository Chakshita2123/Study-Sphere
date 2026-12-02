import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import {
  BarChart3,
  BookCheck,
  CalendarClock,
  CheckSquare,
  LayoutDashboard,
  Sparkles,
  Wand2,
} from 'lucide-react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppShell } from './components/layout/AppShell';
import { ProtectedRoute, PublicOnlyRoute } from './components/layout/ProtectedRoute';
import { ToastProvider } from './components/ui/toast';
import { AuthProvider } from './context/AuthContext';
import { ThemeProvider } from './context/ThemeContext';
import { LoginPage } from './pages/LoginPage';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
import { ProfilePage } from './pages/ProfilePage';
import { RegisterPage } from './pages/RegisterPage';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
    },
  },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route element={<PublicOnlyRoute />}>
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                </Route>

                <Route element={<ProtectedRoute />}>
                  <Route element={<AppShell />}>
                    <Route
                      path="/dashboard"
                      element={
                        <ModulePlaceholderPage
                          title="Dashboard"
                          description="Attendance overview, upcoming deadlines, today's classes, study plan, and weekly hours."
                          icon={LayoutDashboard}
                        />
                      }
                    />
                    <Route
                      path="/attendance"
                      element={
                        <ModulePlaceholderPage
                          title="Subjects & Attendance"
                          description="Track class attendance, target percentages, and safe-miss / must-attend counts."
                          icon={BookCheck}
                        />
                      }
                    />
                    <Route
                      path="/assignments"
                      element={
                        <ModulePlaceholderPage
                          title="Assignment Manager"
                          description="Manage coursework deadlines, priorities, estimated study hours, and status."
                          icon={CheckSquare}
                        />
                      }
                    />
                    <Route
                      path="/timetable"
                      element={
                        <ModulePlaceholderPage
                          title="Timetable & Exams"
                          description="Weekly class schedule and upcoming quiz, midsem, and endsem exam dates."
                          icon={CalendarClock}
                        />
                      }
                    />
                    <Route
                      path="/plan"
                      element={
                        <ModulePlaceholderPage
                          title="Plan My Day"
                          description="Hybrid deterministic + Gemini day planner with adaptive re-planning."
                          icon={Wand2}
                        />
                      }
                    />
                    <Route
                      path="/productivity"
                      element={
                        <ModulePlaceholderPage
                          title="Productivity Tracker"
                          description="Log study sessions and inspect weekly and subject-level analytics."
                          icon={BarChart3}
                        />
                      }
                    />
                    <Route
                      path="/assistant"
                      element={
                        <ModulePlaceholderPage
                          title="AI Study Assistant"
                          description="Explain concepts, summarize notes, and generate practice quizzes."
                          icon={Sparkles}
                        />
                      }
                    />
                    <Route path="/profile" element={<ProfilePage />} />
                  </Route>
                </Route>

                <Route path="*" element={<Navigate to="/dashboard" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
