import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Eye, EyeOff, Loader2, Lock, Mail } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { API_CONFIG_ERROR, ApiClientError } from '../api/client';
import { AuthSplitLayout } from '../components/auth/AuthSplitLayout';
import { GoogleAuthButton } from '../components/auth/GoogleAuthButton';
import { Button } from '../components/ui/button';
import { Input, Label } from '../components/ui/input';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';

const loginSchema = z.object({
  email: z.string().trim().email('Enter a valid email address'),
  password: z.string().min(1, 'Password is required'),
});

type LoginFormValues = z.infer<typeof loginSchema>;

export function LoginPage() {
  const { login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const from =
    (location.state as { from?: { pathname?: string } } | null)?.from?.pathname || '/dashboard';

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });

  const onSubmit = async (values: LoginFormValues) => {
    setServerError(null);
    try {
      const user = await login(values);
      toast({
        variant: 'success',
        title: `Welcome back, ${user.name.split(' ')[0]}`,
      });
      navigate(from, { replace: true });
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Unable to sign in right now. Please try again.';
      setServerError(msg);
    }
  };

  const fillDemoCredentials = () => {
    setServerError(null);
    setValue('email', 'demo@studysphere.app', { shouldValidate: true });
    setValue('password', 'Demo@1234', { shouldValidate: true });
  };

  return (
    <AuthSplitLayout
      title="Welcome back"
      subtitle="Sign in to step back into your academic orbit."
    >
      {import.meta.env.DEV && API_CONFIG_ERROR && (
        <div
          role="alert"
          className="mb-5 rounded-control border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-destructive"
        >
          <p className="font-semibold">API configuration error</p>
          <p className="mt-1">{API_CONFIG_ERROR}</p>
        </div>
      )}

      {serverError && (
        <div
          role="alert"
          className="mb-5 rounded-control border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-destructive"
        >
          {serverError}
        </div>
      )}

      <GoogleAuthButton
        onSuccessRedirect={() => navigate(from, { replace: true })}
        onErrorMessage={setServerError}
      />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div>
          <Label htmlFor="login-email">College Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              id="login-email"
              type="email"
              autoComplete="email"
              placeholder="aarav@campus.edu"
              className={cn(
                'pl-10',
                errors.email &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'login-email-err' : undefined}
              {...register('email')}
            />
          </div>
          {errors.email && (
            <p id="login-email-err" className="mt-1.5 text-xs text-red-700 dark:text-destructive">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <Label htmlFor="login-password">Password</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              id="login-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="current-password"
              placeholder="Enter your password"
              className={cn(
                'pl-10 pr-10',
                errors.password &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'login-pass-err' : undefined}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
              className="absolute right-2.5 top-2 rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p id="login-pass-err" className="mt-1.5 text-xs text-red-700 dark:text-destructive">
              {errors.password.message}
            </p>
          )}
        </div>

        <Button
          type="submit"
          variant="gradient"
          size="lg"
          disabled={isSubmitting}
          className="w-full"
        >
          {isSubmitting ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Signing in...
            </>
          ) : (
            'Sign in'
          )}
        </Button>
      </form>

      <div className="mt-5 flex items-center justify-between gap-2 rounded-control border bg-muted/60 px-3.5 py-2.5 text-xs text-muted-foreground">
        <span className="truncate">
          Demo: <code className="font-mono text-foreground">demo@studysphere.app</code>
        </span>
        <button
          type="button"
          onClick={fillDemoCredentials}
          className="shrink-0 font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
        >
          Fill demo
        </button>
      </div>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        New to StudySphere?{' '}
        <Link to="/register" className="font-semibold text-primary hover:underline">
          Create an account
        </Link>
      </p>
    </AuthSplitLayout>
  );
}
