import { AlertCircle, Eye, EyeOff, Loader2, Sparkles } from 'lucide-react';
import { type SyntheticEvent, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import type { AuthRedirectState } from '@/features/auth/auth.types';
import { useLogin } from '@/features/auth/useAuth';
import { ApiError } from '@/lib/api-client';

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

interface LoginFieldErrors {
  email?: string;
  password?: string;
}

export function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const loginMutation = useLogin();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<LoginFieldErrors>({});

  const redirectTo = (location.state as AuthRedirectState | null)?.from?.pathname ?? '/';

  function validate(): LoginFieldErrors {
    const errors: LoginFieldErrors = {};
    const trimmedEmail = email.trim().toLowerCase();

    if (!trimmedEmail) {
      errors.email = 'Email is required.';
    } else if (!EMAIL_PATTERN.test(trimmedEmail)) {
      errors.email = 'Enter a valid email address.';
    }

    if (!password) {
      errors.password = 'Password is required.';
    } else if (password.length > 128) {
      errors.password = 'Password must be at most 128 characters.';
    }

    return errors;
  }

  function handleSubmit(event: SyntheticEvent<HTMLFormElement>) {
    event.preventDefault();

    const errors = validate();
    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) {
      return;
    }

    loginMutation.mutate(
      { email: email.trim().toLowerCase(), password },
      {
        onSuccess: () => {
          void navigate(redirectTo, { replace: true });
        },
      },
    );
  }

  const serverError =
    loginMutation.error instanceof ApiError
      ? loginMutation.error.message
      : loginMutation.error
        ? 'Unable to sign in right now. Please try again.'
        : null;

  return (
    <div className="flex min-h-screen flex-col items-center justify-center overflow-x-clip bg-background px-4 py-8 text-foreground sm:px-6">
      <div className="w-full max-w-md min-w-0">
        <div className="mb-6 flex flex-col items-center text-center">
          <div className="mb-3 flex size-12 items-center justify-center rounded-2xl bg-gradient-to-br from-accent-primary to-accent-secondary shadow-lg shadow-primary/25">
            <Sparkles className="size-6 text-white" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-foreground">Fin-Folio</span>
          <span className="text-xs text-text-muted">Personal Finance Intelligence</span>
        </div>

        <Card className="border-border/90 bg-card/95 shadow-xl shadow-black/30">
          <CardHeader className="px-5 sm:px-6">
            <CardTitle className="text-xl">Welcome back</CardTitle>
            <CardDescription>
              Sign in to access your accounts, budgets, and insights.
            </CardDescription>
          </CardHeader>

          <CardContent className="px-5 sm:px-6">
            <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
              {serverError && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-xl border border-destructive/40 bg-destructive/10 px-3.5 py-3 text-sm text-destructive"
                >
                  <AlertCircle className="mt-0.5 size-4 shrink-0" />
                  <span className="min-w-0 break-words">{serverError}</span>
                </div>
              )}

              <div className="flex flex-col gap-2">
                <Label htmlFor="login-email">Email</Label>
                <Input
                  id="login-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={event => {
                    setEmail(event.target.value);
                    if (fieldErrors.email) {
                      setFieldErrors(prev => ({ ...prev, email: undefined }));
                    }
                  }}
                  aria-invalid={Boolean(fieldErrors.email)}
                  aria-describedby={fieldErrors.email ? 'login-email-error' : undefined}
                  disabled={loginMutation.isPending}
                />
                {fieldErrors.email && (
                  <p id="login-email-error" className="text-xs text-destructive">
                    {fieldErrors.email}
                  </p>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <Label htmlFor="login-password">Password</Label>
                <div className="relative">
                  <Input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={event => {
                      setPassword(event.target.value);
                      if (fieldErrors.password) {
                        setFieldErrors(prev => ({ ...prev, password: undefined }));
                      }
                    }}
                    aria-invalid={Boolean(fieldErrors.password)}
                    aria-describedby={fieldErrors.password ? 'login-password-error' : undefined}
                    disabled={loginMutation.isPending}
                    className="pr-11"
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={() => {
                      setShowPassword(prev => !prev);
                    }}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    disabled={loginMutation.isPending}
                    className="absolute top-1/2 right-1 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                  </Button>
                </div>
                {fieldErrors.password && (
                  <p id="login-password-error" className="text-xs text-destructive">
                    {fieldErrors.password}
                  </p>
                )}
              </div>

              <Button
                type="submit"
                size="lg"
                disabled={loginMutation.isPending}
                className="mt-1 min-h-11 w-full"
              >
                {loginMutation.isPending ? (
                  <>
                    <Loader2 className="size-4 animate-spin" />
                    <span>Signing in…</span>
                  </>
                ) : (
                  'Sign in'
                )}
              </Button>
            </form>
          </CardContent>

          <CardFooter className="justify-center border-t border-border/70 px-5 pt-5 text-sm text-muted-foreground sm:px-6">
            <span>
              Don&apos;t have an account?{' '}
              <Link
                to="/register"
                className="font-medium text-primary underline-offset-4 hover:underline"
              >
                Create one
              </Link>
            </span>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
