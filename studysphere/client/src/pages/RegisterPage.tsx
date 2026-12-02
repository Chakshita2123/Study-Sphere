import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Eye, EyeOff, Loader2, Lock, Mail, User } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useNavigate } from 'react-router-dom';
import { z } from 'zod';
import { ApiClientError } from '../api/client';
import { AuthSplitLayout } from '../components/auth/AuthSplitLayout';
import { Button } from '../components/ui/button';
import { Input, Label } from '../components/ui/input';
import { useToast } from '../components/ui/toast';
import { useAuth } from '../context/AuthContext';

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

  const onSubmit = async (values: RegisterFormValues) => {
    setServerError(null);
    try {
      const detectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const user = await registerUser({
        ...values,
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
      {serverError && (
        <div
          role="alert"
          className="mb-5 rounded-control border border-destructive/30 bg-destructive/10 px-3.5 py-2.5 text-sm text-destructive"
        >
          {serverError}
        </div>
      )}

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
              className="pl-10"
              aria-invalid={Boolean(errors.name)}
              aria-describedby={errors.name ? 'reg-name-err' : undefined}
              {...register('name')}
            />
          </div>
          {errors.name && (
            <p id="reg-name-err" className="mt-1.5 text-xs text-destructive">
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
              className="pl-10"
              aria-invalid={Boolean(errors.email)}
              aria-describedby={errors.email ? 'reg-email-err' : undefined}
              {...register('email')}
            />
          </div>
          {errors.email && (
            <p id="reg-email-err" className="mt-1.5 text-xs text-destructive">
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
              className="pl-10 pr-10"
              aria-invalid={Boolean(errors.password)}
              aria-describedby={errors.password ? 'reg-pass-err' : undefined}
              {...register('password')}
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              className="absolute right-2.5 top-2 rounded-sm p-1 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
            >
              {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
            </button>
          </div>
          {errors.password && (
            <p id="reg-pass-err" className="mt-1.5 text-xs text-destructive">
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
                className="pl-10"
                {...register('college')}
              />
            </div>
          </div>

          <div>
            <Label htmlFor="reg-semester">
              Semester <span className="text-muted-foreground">(optional)</span>
            </Label>
            <Input id="reg-semester" type="text" placeholder="Semester 5" {...register('semester')} />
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
