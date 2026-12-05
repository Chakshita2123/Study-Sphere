import { useState } from 'react';
import { GoogleLogin, type CredentialResponse } from '@react-oauth/google';
import { Loader2 } from 'lucide-react';
import { ApiClientError } from '../../api/client';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { useToast } from '../ui/toast';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() || '';

interface GoogleAuthButtonProps {
  onSuccessRedirect: () => void;
  onErrorMessage?: (message: string | null) => void;
}

export function GoogleAuthButton({
  onSuccessRedirect,
  onErrorMessage,
}: GoogleAuthButtonProps) {
  const { loginWithGoogle } = useAuth();
  const { theme } = useTheme();
  const { toast } = useToast();
  const [isExchanging, setIsExchanging] = useState(false);

  if (!GOOGLE_CLIENT_ID) {
    return null;
  }

  const handleSuccess = async (response: CredentialResponse) => {
    const idToken = response.credential;
    if (!idToken) {
      const msg = 'Google sign-in did not return a valid credential. Please try again.';
      onErrorMessage?.(msg);
      toast({ variant: 'error', title: 'Google sign-in failed', description: msg });
      return;
    }

    setIsExchanging(true);
    onErrorMessage?.(null);
    try {
      const detectedTimezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      const user = await loginWithGoogle({
        idToken,
        timezone: detectedTimezone || 'Asia/Kolkata',
      });
      toast({
        variant: 'success',
        title: `Welcome, ${user.name.split(' ')[0]}`,
      });
      onSuccessRedirect();
    } catch (error) {
      const msg =
        error instanceof ApiClientError
          ? error.message
          : 'Unable to complete Google sign-in right now. Please try again.';
      onErrorMessage?.(msg);
      toast({
        variant: 'error',
        title: 'Google sign-in failed',
        description: msg,
      });
    } finally {
      setIsExchanging(false);
    }
  };

  const handleError = () => {
    const msg =
      'Google sign-in was cancelled or blocked by your browser popup settings. Please try again.';
    onErrorMessage?.(msg);
    toast({
      variant: 'error',
      title: 'Google sign-in interrupted',
      description: msg,
    });
  };

  return (
    <div className="mb-5 space-y-4">
      <div className="relative flex min-h-[44px] w-full items-center justify-center overflow-hidden rounded-control border bg-card px-2 py-1 shadow-orbit-sm">
        {isExchanging ? (
          <div
            role="status"
            className="flex h-10 items-center justify-center gap-2 text-sm font-medium text-muted-foreground"
          >
            <Loader2 className="h-4 w-4 animate-spin text-primary" />
            <span>Signing in with Google...</span>
          </div>
        ) : (
          <div className="flex w-full justify-center">
            <GoogleLogin
              onSuccess={(cred) => void handleSuccess(cred)}
              onError={handleError}
              theme={theme === 'dark' ? 'filled_black' : 'outline'}
              size="large"
              text="continue_with"
              shape="rectangular"
              width="340"
            />
          </div>
        )}
      </div>

      <div className="relative flex items-center py-0.5">
        <div className="flex-grow border-t border-border" />
        <span className="mx-3 shrink-0 text-xs font-medium uppercase tracking-wider text-muted-foreground">
          or
        </span>
        <div className="flex-grow border-t border-border" />
      </div>
    </div>
  );
}
