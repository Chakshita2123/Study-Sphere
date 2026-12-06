import { Loader2, WifiOff } from 'lucide-react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { API_CONFIG_ERROR } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../ui/button';
import { Card, CardContent } from '../ui/card';

function FullScreenAuthLoader() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background">
      <div className="flex flex-col items-center gap-3 text-muted-foreground">
        <Loader2 className="h-7 w-7 animate-spin text-primary" />
        <p className="text-sm font-medium">Loading your campus workspace...</p>
      </div>
    </div>
  );
}

function ApiUnreachableScreen({ onRetry, onSignOut }: { onRetry: () => void; onSignOut: () => void }) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <Card className="w-full max-w-md shadow-orbit-md">
        <CardContent className="flex flex-col items-center p-6 text-center sm:p-8">
          <div className="mb-4 flex h-11 w-11 items-center justify-center rounded-control bg-warning/15 text-amber-700 dark:text-warning">
            <WifiOff className="h-5 w-5" />
          </div>
          <h1 className="font-display text-xl font-bold tracking-tight">
            {API_CONFIG_ERROR ? 'API configuration error' : 'StudySphere server is unreachable'}
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            {API_CONFIG_ERROR ??
              'We could not connect to the backend API. Make sure the server is running and try again.'}
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Button variant="gradient" onClick={onRetry}>
              Retry Connection
            </Button>
            <Button variant="outline" onClick={onSignOut}>
              Back to Sign In
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export function ProtectedRoute() {
  const { isAuthenticated, isLoading, apiUnreachable, refreshUser, logout } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <FullScreenAuthLoader />;
  }

  if (apiUnreachable) {
    return (
      <ApiUnreachableScreen
        onRetry={() => void refreshUser()}
        onSignOut={() => void logout()}
      />
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}

export function PublicOnlyRoute() {
  const { isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return <FullScreenAuthLoader />;
  }

  if (isAuthenticated) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
