import { ArrowLeft, Compass } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../components/ui/button';
import { Card, CardContent } from '../components/ui/card';
import { useAuth } from '../context/AuthContext';

export function NotFoundPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="flex min-h-screen items-center justify-center bg-background p-6 text-foreground">
      <Card className="w-full max-w-md shadow-orbit-md">
        <CardContent className="flex flex-col items-center p-8 text-center">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
            <Compass className="h-7 w-7" />
          </div>
          <p className="font-mono text-xs font-semibold uppercase tracking-widest text-primary">
            404 · Page Not Found
          </p>
          <h1 className="mt-2 font-display text-2xl font-bold tracking-tight">
            Off your campus orbit
          </h1>
          <p className="mt-2 text-sm text-muted-foreground">
            The page you requested does not exist or may have moved.
          </p>
          <div className="mt-6">
            <Link to={isAuthenticated ? '/dashboard' : '/login'}>
              <Button variant="gradient">
                <ArrowLeft className="h-4 w-4" />
                {isAuthenticated ? 'Back to Dashboard' : 'Go to Sign In'}
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
