import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Check, Eye, EyeOff, Loader2, Lock, Mail, User } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { API_CONFIG_ERROR, ApiClientError } from '../api/client';
import { AuthSplitLayout } from '../components/auth/AuthSplitLayout';
import { GoogleAuthButton } from '../components/auth/GoogleAuthButton';
import { Button } from '../components/ui/button';
import { Input, Label } from '../components/ui/input';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';
import { cn } from '../lib/utils';

const registerSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(80),
  email: z.string().trim().email('Enter a valid email address'),
  password: z
    .string()
    .min(8, 'Password must be at least 8 characters')
    .regex(/[A-Za-z]/, 'Include at least one letter')
    .regex(/\d/, 'Include at least one number'),
  college: z.string().trim().max(120),
  semester: z.string().trim().max(40),
});

type RegisterFormValues = z.infer<typeof registerSchema>;

export function RegisterPage() {
  const { register: registerUser } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      name: '',
      email: '',
      password: '',
      college: '',
      semester: '',
    },
  });

  const passwordValue = watch('password');
  const passwordChecks = [
    { label: '8+ chars', ok: passwordValue.length >= 8 },
    { label: '1 letter', ok: /[A-Za-z]/.test(passwordValue) },
    { label: '1 number', ok: /\d/.test(passwordValue) },
  ];

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const detectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const user = await registerUser({
        name: values.name,
        email: values.email,
        password: values.password,
        college: values.college || undefined,
        semester: values.semester || undefined,
        timezone: detectedTimezone || 'Asia/Kolkata',
      });
      toast({
        variant: 'success',
        title: `Welcome to StudySphere, ${user.name.split(' ')[0]}`,
      });
      navigate('/dashboard', { replace: true });
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Unable to create account right now. Please try again.';
      setServerError(msg);
    }
  };

  return (
    <AuthSplitLayout
      title="Create your account"
      subtitle="Set up your campus dashboard in under a minute."
    >
      {API_CONFIG_ERROR && (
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
        onSuccessRedirect={() => navigate('/dashboard', { replace: true })}
        onErrorMessage={setServerError}
      />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
        <div>
          <Label htmlFor="reg-name">Full Name</Label>
          <div className="relative">
            <User className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              id="reg-name"
              type="text"
              autoComplete="name"
              placeholder="Aarav Sharma"
              className={cn(
                'pl-10',
                errors.name &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'reg-name-err' : undefined}
              {...register('name')}
            />
          </div>
          {errors.name && (
            <p id="reg-name-err" className="mt-1.5 text-xs text-red-700 dark:text-destructive">
              {errors.name.message}
            </p>
          )}
        </div>

        <div>
          <Label htmlFor="reg-email">College Email</Label>
          <div className="relative">
            <Mail className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              id="reg-email"
              type="email"
              autoComplete="email"
              placeholder="aarav@campus.edu"
              className={cn(
                'pl-10',
                errors.email &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'reg-email-err' : undefined}
              {...register('email')}
            />
          </div>
          {errors.email && (
            <p id="reg-email-err" className="mt-1.5 text-xs text-red-700 dark:text-destructive">
              {errors.email.message}
            </p>
          )}
        </div>

        <div>
          <Label htmlFor="reg-password">Password</Label>
          <div className="relative">
            <Lock className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
            <Input
              id="reg-password"
              type={showPassword ? 'text' : 'password'}
              autoComplete="new-password"
              placeholder="Min 8 chars, letters & numbers"
              className={cn(
                'pl-10 pr-10',
                errors.password &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'reg-pass-err reg-pass-rules' : 'reg-pass-rules'}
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
          <div id="reg-pass-rules" className="mt-2 flex flex-wrap gap-2">
            {passwordChecks.map((rule) => (
              <span
                key={rule.label}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
                  rule.ok
                    ? 'border-success/25 bg-success/10 text-emerald-700 dark:text-success'
                    : 'border-border bg-muted/60 text-muted-foreground',
                )}
              >
                {rule.ok && <Check className="h-3 w-3" />}
                {rule.label}
              </span>
            ))}
          </div>
          {errors.password && (
            <p id="reg-pass-err" className="mt-1.5 text-xs text-red-700 dark:text-destructive">
              {errors.password.message}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="reg-college">
              College <span className="text-muted-foreground">(optional)</span>
            </Label>
            <div className="relative">
              <Building2 className="pointer-events-none absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                id="reg-college"
                type="text"
                placeholder="NIT Trichy"
                className={cn(
                  'pl-10',
                  errors.college &&
                    'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
                )}
                aria-invalid={Boolean(errors.college)}
                aria-describedby={errors.college ? 'reg-college-err' : undefined}
                {...register('college')}
              />
            </div>
            {errors.college && (
              <p id="reg-college-err" className="mt-1.5 text-xs text-red-700 dark:text-destructive">
                {errors.college.message}
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="reg-semester">
              Semester <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Input
              id="reg-semester"
              type="text"
              placeholder="Semester 5"
              className={cn(
                errors.semester &&
                  'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
              )}
              aria-invalid={Boolean(errors.semester)}
              aria-describedby={errors.semester ? 'reg-semester-err' : undefined}
              {...register('semester')}
            />
            {errors.semester && (
              <p id="reg-semester-err" className="mt-1.5 text-xs text-red-700 dark:text-destructive">
                {errors.semester.message}
              </p>
            )}
          </div>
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
              Creating account...
            </>
          ) : (
            'Create account'
          )}
        </Button>
      </form>

      <p className="mt-6 text-center text-sm text-muted-foreground">
        Already have an account?{' '}
        <Link to="/login" className="font-semibold text-primary hover:underline">
          Sign in
        </Link>
      </p>
    </AuthSplitLayout>
  );
}
