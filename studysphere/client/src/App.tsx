import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, PublicOnlyRoute } from './components/layout/ProtectedRoute';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
import { LoginPage } from './pages/LoginPage';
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

function TempAuthHome() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen bg-background p-6">
      <div className="mx-auto max-w-3xl space-y-6 rounded-2xl border bg-card p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold">Welcome, {user?.name}</h1>
            <p className="text-sm text-muted-foreground">
              {user?.college || 'College not set'} · {user?.semester || 'Semester not set'} ·{' '}
              {user?.timezone}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-muted"
            >
              Theme: {theme}
            </button>
            <Link
              to="/profile"
              className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-muted"
            >
              Profile
            </Link>
            <button
              type="button"
              onClick={() => void logout()}
              className="rounded-lg bg-destructive px-3 py-1.5 text-sm font-medium text-destructive-foreground"
            >
              Logout
            </button>
          </div>
        </div>
        <p className="text-sm text-muted-foreground">
          Authentication and protected routing are active. The full StudySphere AppShell and
          academic modules come next in Step 2c+.
        </p>
      </div>
    </div>
  );
}

function TempProfileShell() {
  const { logout } = useAuth();
  return (
    <div className="min-h-screen bg-background p-6">
      <div className="mx-auto mb-6 flex max-w-2xl items-center justify-between">
        <Link to="/dashboard" className="text-sm font-medium text-primary hover:underline">
          ← Back to Dashboard
        </Link>
        <button
          type="button"
          onClick={() => void logout()}
          className="rounded-lg border px-3 py-1.5 text-sm font-medium hover:bg-muted"
        >
          Logout
        </button>
      </div>
      <ProfilePage />
    </div>
  );
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <BrowserRouter>
            <Routes>
              <Route element={<PublicOnlyRoute />}>
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
              </Route>

              <Route element={<ProtectedRoute />}>
                <Route path="/dashboard" element={<TempAuthHome />} />
                <Route path="/profile" element={<TempProfileShell />} />
              </Route>

              <Route path="*" element={<Navigate to="/dashboard" replace />} />
            </Routes>
          </BrowserRouter>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
